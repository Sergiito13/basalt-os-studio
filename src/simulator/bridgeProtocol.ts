import { type Appearance, isAppearance } from '../core/appearance';
import {
  capabilitiesBytes,
  decodeCapabilities,
  decodeDiagnostics,
  decodeHardware,
  diagnosticBytes,
  type DiagnosticCommand,
  type DiagnosticSnapshot,
  hardwareBytes,
  isDiagnosticCommand,
} from './diagnostics';
import {
  decodeEnergy,
  energyBytes,
  type EnergyCommand,
  isEnergyCommand,
} from './energy';
import { decodePerformance, performanceBytes } from './performance';
import { type SuiteRoute, suiteRoutes } from './regressionSuite';
import {
  decodeStorage,
  isStorageCommand,
  storageBytes,
  type StorageCommand,
} from './storage';
import { type ReplayDirection, replaySteps } from './testReplay';
export const frameBytes = 240 * 135 * 2;
const header = Buffer.from([66, 83, 70, 49, 240, 0, 135, 0]);
const header2 = Buffer.from([66, 83, 70, 50, 240, 0, 135, 0]);
const header3 = Buffer.from([66, 83, 70, 51, 240, 0, 135, 0]);
const header4 = Buffer.from([66, 83, 70, 52, 240, 0, 135, 0]);
const header5 = Buffer.from([66, 83, 70, 53, 240, 0, 135, 0]);
const header6 = Buffer.from([66, 83, 70, 54, 240, 0, 135, 0]);
const header7 = Buffer.from([66, 83, 70, 55, 240, 0, 135, 0]);
const headers = [header, header2, header3, header4, header5, header6, header7];
const trailers = [
  0,
  0,
  0,
  hardwareBytes,
  energyBytes,
  storageBytes,
  capabilitiesBytes,
  performanceBytes,
];
const controlActions = [
  'ready',
  'start',
  'startHardware',
  'startEnergy',
  'startStandby',
  'cancelStandby',
  'startStorage',
  'startStorageFile',
  'cancelStorageFile',
  'startCapabilities',
  'startPerformance',
  'startRecoveryInterrupted',
  'startRecoveryCorrupt',
  'startRecoveryStable',
  'stop',
  'restart',
  'exportDiagnostics',
  'visualBaseline',
  'visualCurrent',
  'visualClear',
  'replayVertical',
  'replayHorizontal',
  'cancelReplay',
  'cancelSuite',
  'loadReplay',
] as const;
type ControlAction = (typeof controlActions)[number];

export type PreviewAction =
  | { type: ControlAction }
  | { type: 'key'; code: number }
  | { type: 'diagnostic'; code: DiagnosticCommand }
  | { type: 'energy'; code: EnergyCommand }
  | { type: 'storage'; code: StorageCommand }
  | { type: 'appearance'; appearance: Appearance }
  | { type: 'runReplay' | 'saveReplay'; steps: ReplayDirection[] }
  | { type: 'runSuite'; routes: SuiteRoute[]; compare?: true };

export function isKey(code: unknown): code is number {
  return (
    typeof code === 'number' &&
    Number.isInteger(code) &&
    ([8, 9, 13, 27].includes(code) ||
      (code >= 32 && code <= 126) ||
      (code >= 128 && code <= 134))
  );
}

function control(type: unknown): type is ControlAction {
  return controlActions.some((action) => action === type);
}
function appearanceAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 &&
    'appearance' in value &&
    isAppearance(value.appearance)
    ? { type: 'appearance', appearance: value.appearance }
    : undefined;
}

type CodedType = 'key' | 'diagnostic' | 'energy' | 'storage';
function codedType(type: unknown): type is CodedType {
  return (
    type === 'key' ||
    type === 'diagnostic' ||
    type === 'energy' ||
    type === 'storage'
  );
}
function codedValue(type: CodedType, code: unknown): PreviewAction | undefined {
  switch (type) {
    case 'key':
      return isKey(code) ? { type, code } : undefined;
    case 'diagnostic':
      return isDiagnosticCommand(code) ? { type, code } : undefined;
    case 'energy':
      return isEnergyCommand(code) ? { type, code } : undefined;
    case 'storage':
      return isStorageCommand(code) ? { type, code } : undefined;
  }
}
function codedAction(
  value: object,
  type: CodedType,
): PreviewAction | undefined {
  if (Object.keys(value).length !== 2 || !('code' in value)) return undefined;
  return codedValue(type, value.code);
}
function sequenceAction(
  value: object,
  type: 'runReplay' | 'saveReplay',
): PreviewAction | undefined {
  const steps =
    Object.keys(value).length === 2 && 'steps' in value
      ? replaySteps(value.steps)
      : undefined;
  return steps ? { type, steps } : undefined;
}

function suiteAction(value: object): PreviewAction | undefined {
  if (!('routes' in value) || !Object.hasOwn(value, 'routes')) return undefined;
  const routes = suiteRoutes(value.routes);
  if (!routes) return undefined;
  const count = Object.keys(value).length;
  if (count === 2 && !('compare' in value)) return { type: 'runSuite', routes };
  if (
    count === 3 &&
    'compare' in value &&
    Object.hasOwn(value, 'compare') &&
    value.compare === true
  )
    return { type: 'runSuite', routes, compare: true };
  return undefined;
}

export function previewAction(value: unknown): PreviewAction | undefined {
  if (!value || typeof value !== 'object' || !('type' in value))
    return undefined;
  if (control(value.type))
    return Object.keys(value).length === 1 ? { type: value.type } : undefined;
  return codedType(value.type)
    ? codedAction(value, value.type)
    : extraAction(value, value.type);
}

function extraAction(value: object, type: unknown): PreviewAction | undefined {
  if (type === 'appearance') return appearanceAction(value);
  if (type === 'runSuite') return suiteAction(value);
  if (type === 'runReplay' || type === 'saveReplay')
    return sequenceAction(value, type);
  return undefined;
}
/** Fixed-size, backwards-compatible accumulator. Multiple/oversized frames are protocol failures. */
export class FrameReader {
  private readonly data = Buffer.alloc(
    header.length + frameBytes + diagnosticBytes + Math.max(...trailers),
  );
  private used = 0;
  private version: number | undefined;
  diagnostics: DiagnosticSnapshot | undefined;
  private resolveVersion(): number {
    const prefix = this.data.subarray(0, header.length);
    const version =
      headers.findIndex((candidate) => prefix.equals(candidate)) + 1;
    if (!version || (this.version !== undefined && this.version !== version))
      throw new Error('Unsupported simulator frame');
    this.version = version;
    return version;
  }
  private decodeMetadata(
    version: number,
    length: number,
  ): DiagnosticSnapshot | undefined {
    if (version === 1) return undefined;
    const start = header.length + frameBytes;
    const diagnostics = decodeDiagnostics(
      this.data.subarray(start, start + diagnosticBytes),
      version >= 3,
    );
    if (version === 7)
      return {
        ...diagnostics,
        performance: decodePerformance(
          this.data.subarray(start + diagnosticBytes, length),
        ),
      };
    if (version === 6)
      return {
        ...diagnostics,
        capabilities: decodeCapabilities(
          this.data.subarray(start + diagnosticBytes, length),
        ),
      };
    if (version === 5)
      return {
        ...diagnostics,
        storage: decodeStorage(
          this.data.subarray(start + diagnosticBytes, length),
        ),
      };
    if (version === 4)
      return {
        ...diagnostics,
        energy: decodeEnergy(
          this.data.subarray(start + diagnosticBytes, length),
        ),
      };
    return version === 3
      ? {
          ...diagnostics,
          hardware: decodeHardware(
            this.data.subarray(start + diagnosticBytes, length),
          ),
        }
      : diagnostics;
  }
  push(chunk: Buffer): string | undefined {
    if (chunk.length > this.data.length - this.used)
      throw new Error('Oversized simulator frame');
    chunk.copy(this.data, this.used);
    this.used += chunk.length;
    if (this.used < header.length) return undefined;
    const version = this.resolveVersion();
    const length =
      header.length +
      frameBytes +
      (version >= 2 ? diagnosticBytes : 0) +
      (trailers[version] ?? 0);
    if (this.used > length) throw new Error('Oversized simulator frame');
    if (this.used !== length) return undefined;
    this.diagnostics = this.decodeMetadata(version, length);
    this.used = 0;
    return this.data
      .subarray(header.length, header.length + frameBytes)
      .toString('base64');
  }
}
