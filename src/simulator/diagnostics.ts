import { type EnergySnapshot } from './energy';
import { type PerformanceSnapshot } from './performance';
import { type StorageSnapshot } from './storage';

export const diagnosticBytes = 168;
export const hardwareBytes = 5;
export const capabilitiesBytes = 7;
export const capabilityLabels = [
  'Display',
  'Keyboard',
  'microSD',
  'Battery',
  'Wi-Fi',
  'Bluetooth',
  'Audio',
] as const;
export const capabilityStates = [
  'Not measured',
  'Pending',
  'Observed',
  'Simulated',
  'Unavailable',
  'Failure observed',
  'No driver',
] as const;
export function decodeCapabilities(bytes: Buffer): readonly number[] {
  if (bytes.length !== capabilitiesBytes)
    throw new Error('Invalid capabilities');
  return Array.from(bytes, (state) =>
    bounded(state, capabilityStates.length - 1),
  );
}
export interface HardwareCheckSnapshot {
  readonly step: number;
  readonly pixels: number;
  readonly keyboard: number;
  readonly keys: number;
  readonly ready: boolean;
}
export function decodeHardware(bytes: Buffer): HardwareCheckSnapshot {
  if (bytes.length !== hardwareBytes) throw new Error('Invalid hardware check');
  return {
    step: bounded(bytes[0], 8),
    pixels: bounded(bytes[1], 3),
    keyboard: bounded(bytes[2], 3),
    keys: bounded(bytes[3], 15),
    ready: bounded(bytes[4], 1) === 1,
  };
}
export const diagnosticCommands = [135, 136, 137, 138, 139, 140] as const;
export type DiagnosticCommand = (typeof diagnosticCommands)[number];
export function isDiagnosticCommand(
  value: unknown,
): value is DiagnosticCommand {
  return (
    typeof value === 'number' &&
    diagnosticCommands.some((code) => code === value)
  );
}
export const eventNames = [
  'Boot',
  'Simulated boot',
  'Software reset',
  'Watchdog reset',
  'Panic reset',
  'Brownout reset',
  'NVS failed',
  'Settings warning',
  'Settings failed',
  'RAM warning',
  'RAM failed',
  'Flash warning',
  'Flash failed',
  'LCD init failed',
  'LCD transfer failed',
  'Keyboard init failed',
  'Keyboard IO',
  'Keyboard lost',
  'Pending cleanup',
  'Session ready',
  'SD ready',
  'SD unavailable',
  'SD failed',
  'Degraded SD',
  'Recovered SD',
  'Degraded RAM',
  'Recovered RAM',
  'Degraded Wi-Fi',
  'Recovered Wi-Fi',
  'Interrupted boot',
  'Safe settings restored',
  'App step overrun',
  'App cancellation requested',
  'App finished',
  'App failed',
  'Battery saver enabled',
  'Battery saver disabled',
  'Settings saved',
  'Sessions busy',
] as const;
export interface DiagnosticSnapshot {
  readonly hardware?: HardwareCheckSnapshot;
  readonly capabilities?: readonly number[];
  readonly energy?: EnergySnapshot;
  readonly storage?: StorageSnapshot;
  readonly performance?: PerformanceSnapshot;
  readonly bootStep: number;
  readonly faults: number;
  readonly degraded: number;
  readonly overwritten: number;
  readonly events: readonly {
    readonly seconds: number;
    readonly code: number;
  }[];
}
function bounded(value: number | undefined, max: number): number {
  if (value === undefined || value > max)
    throw new Error('Invalid diagnostics');
  return value;
}
export function decodeDiagnostics(
  bytes: Buffer,
  extended = false,
): DiagnosticSnapshot {
  if (bytes.length !== diagnosticBytes) throw new Error('Invalid diagnostics');
  const bootStep = bounded(bytes[0], 32),
    faults = bounded(bytes[1], 7),
    degraded = bounded(bytes[2], 7),
    count = bounded(bytes[3], 32);
  const events = [];
  const eventLimit = extended ? eventNames.length : 31;
  for (let i = 0; i < count; i++) {
    const offset = 8 + i * 5;
    const code = bytes[offset];
    if (code === undefined || code >= eventLimit)
      throw new Error('Invalid event');
    events.push({ code, seconds: bytes.readUInt32LE(offset + 1) });
  }
  return {
    bootStep,
    faults,
    degraded,
    overwritten: bytes.readUInt32LE(4),
    events,
  };
}
