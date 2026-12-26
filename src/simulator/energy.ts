export const energyBytes = 40;
export const energyStates = [
  'Active',
  'Short idle',
  'Long idle / light sleep',
  'Off / deep sleep',
] as const;
export const energyCommands = [141, 142, 143, 144, 145, 146, 147] as const;
export type EnergyCommand = (typeof energyCommands)[number];

export function isEnergyCommand(value: unknown): value is EnergyCommand {
  return (
    typeof value === 'number' && energyCommands.some((code) => code === value)
  );
}

export interface EnergySnapshot {
  readonly state: number;
  readonly brightness: number;
  readonly battery: number | null;
  readonly low: boolean;
  readonly transfers: boolean;
  readonly checkpointFailed: boolean;
  readonly dwellMs: readonly [number, number, number, number];
  readonly wakes: number;
  readonly lastWakeMs: number | null;
  readonly firstKeyMs: number | null;
  readonly elapsedMs: number;
  readonly deadlineMs: number | null;
}

function optional(bytes: Buffer, offset: number): number | null {
  const value = bytes.readUInt32LE(offset);
  return value === 0xffffffff ? null : value;
}

export function decodeEnergy(bytes: Buffer): EnergySnapshot {
  if (bytes.length !== energyBytes) throw new Error('Invalid energy trailer');
  const state = bytes.readUInt8(0);
  const brightness = bytes.readUInt8(1);
  const battery = bytes.readUInt8(2);
  const flags = bytes.readUInt8(3);
  const transfers = (flags & 2) !== 0;
  if (
    state >= energyStates.length ||
    brightness > 100 ||
    (battery > 100 && battery !== 255) ||
    flags > 7 ||
    state >= 2 !== (brightness === 0) ||
    transfers !== (state === 0)
  )
    throw new Error('Invalid energy trailer');
  return {
    state,
    brightness,
    battery: battery === 255 ? null : battery,
    low: (flags & 1) !== 0,
    transfers,
    checkpointFailed: (flags & 4) !== 0,
    dwellMs: [
      bytes.readUInt32LE(4),
      bytes.readUInt32LE(8),
      bytes.readUInt32LE(12),
      bytes.readUInt32LE(16),
    ],
    wakes: bytes.readUInt32LE(20),
    lastWakeMs: optional(bytes, 24),
    firstKeyMs: optional(bytes, 28),
    elapsedMs: bytes.readUInt32LE(32),
    deadlineMs: optional(bytes, 36),
  };
}

export interface EnergyTransition {
  readonly elapsedMs: number;
  readonly state: number;
  readonly brightness: number;
  readonly battery: number | null;
  readonly low: boolean;
  readonly checkpointFailed: boolean;
}

/** Only record observed changes, not periodic replies. A new process resets all history. */
export class EnergyTimeline {
  private entries: EnergyTransition[] = [];
  get events(): readonly EnergyTransition[] {
    return this.entries.slice();
  }
  reset(): void {
    this.entries = [];
  }
  observe(snapshot: EnergySnapshot): void {
    const { elapsedMs, state, brightness, battery, low, checkpointFailed } =
      snapshot;
    const last = this.entries.at(-1);
    if (
      last &&
      last.state === state &&
      last.brightness === brightness &&
      last.battery === battery &&
      last.low === low &&
      last.checkpointFailed === checkpointFailed
    )
      return;
    this.entries.push({
      elapsedMs,
      state,
      brightness,
      battery,
      low,
      checkpointFailed,
    });
    if (this.entries.length > 32) this.entries.shift();
  }
}
