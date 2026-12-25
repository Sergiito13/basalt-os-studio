import { type Appearance, isAppearance } from '../core/appearance';
import {
  decodeDiagnostics,
  decodeHardware,
  diagnosticBytes,
  type DiagnosticCommand,
  type DiagnosticSnapshot,
  hardwareBytes,
  isDiagnosticCommand,
} from './diagnostics';
export const frameBytes = 240 * 135 * 2;
const header = Buffer.from([66, 83, 70, 49, 240, 0, 135, 0]);
const header2 = Buffer.from([66, 83, 70, 50, 240, 0, 135, 0]);
const header3 = Buffer.from([66, 83, 70, 51, 240, 0, 135, 0]);
export type PreviewAction =
  | {
      type:
        | 'ready'
        | 'start'
        | 'startHardware'
        | 'stop'
        | 'restart'
        | 'exportDiagnostics';
    }
  | { type: 'key'; code: number }
  | { type: 'diagnostic'; code: DiagnosticCommand }
  | { type: 'appearance'; appearance: Appearance };

export function isKey(code: unknown): code is number {
  return (
    typeof code === 'number' &&
    Number.isInteger(code) &&
    ([8, 9, 13, 27].includes(code) ||
      (code >= 32 && code <= 126) ||
      (code >= 128 && code <= 134))
  );
}

function control(
  type: unknown,
): type is
  | 'ready'
  | 'start'
  | 'startHardware'
  | 'stop'
  | 'restart'
  | 'exportDiagnostics' {
  return (
    type === 'ready' ||
    type === 'start' ||
    type === 'startHardware' ||
    type === 'stop' ||
    type === 'restart' ||
    type === 'exportDiagnostics'
  );
}

function keyAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 && 'code' in value && isKey(value.code)
    ? { type: 'key', code: value.code }
    : undefined;
}

function appearanceAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 &&
    'appearance' in value &&
    isAppearance(value.appearance)
    ? { type: 'appearance', appearance: value.appearance }
    : undefined;
}

function diagnosticAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 &&
    'code' in value &&
    isDiagnosticCommand(value.code)
    ? { type: 'diagnostic', code: value.code }
    : undefined;
}

export function previewAction(value: unknown): PreviewAction | undefined {
  if (!value || typeof value !== 'object' || !('type' in value))
    return undefined;
  if (control(value.type))
    return Object.keys(value).length === 1 ? { type: value.type } : undefined;
  if (value.type === 'appearance') return appearanceAction(value);
  if (value.type === 'diagnostic') return diagnosticAction(value);
  return value.type === 'key' ? keyAction(value) : undefined;
}

/** Fixed-size, backwards-compatible accumulator. Multiple/oversized frames are protocol failures. */
export class FrameReader {
  private readonly data = Buffer.alloc(
    header.length + frameBytes + diagnosticBytes + hardwareBytes,
  );
  private used = 0;
  private version: number | undefined;
  diagnostics: DiagnosticSnapshot | undefined;
  private resolveVersion(): number {
    const prefix = this.data.subarray(0, header.length);
    const version = prefix.equals(header)
      ? 1
      : prefix.equals(header2)
        ? 2
        : prefix.equals(header3)
          ? 3
          : 0;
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
      version === 3,
    );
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
      (version === 3 ? hardwareBytes : 0);
    if (this.used > length) throw new Error('Oversized simulator frame');
    if (this.used !== length) return undefined;
    this.diagnostics = this.decodeMetadata(version, length);
    this.used = 0;
    return this.data
      .subarray(header.length, header.length + frameBytes)
      .toString('base64');
  }
}
