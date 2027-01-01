import { createHash } from 'node:crypto';

import {
  type BuildRecord,
  type ConfigValues,
  type DiramMetrics,
  type FirmwareMetrics,
  type FirmwareProfile,
  isFirmwareProfile,
  type MemoryRegion,
  recordOf,
} from '../core/buildTypes';
import { validConfig } from '../core/espIdfConfig';
import {
  consistentMemorySections,
  validMemorySections,
} from './memorySections';

export const historyKey = 'basaltStudio.firmwareHistory.v1';
export const profileLimit = 5;
export const historyLimit = 60;
type Status = 'passed' | 'failed' | 'cancelled' | 'unavailable';
export interface HistoryEntry {
  readonly checkout: string;
  readonly profile: FirmwareProfile;
  readonly status: Status;
  readonly time: number;
  readonly firmware?: FirmwareMetrics;
  readonly diram?: DiramMetrics;
  readonly memory?: MemoryRegion[];
  readonly config?: ConfigValues;
}
export interface HistoryStorage {
  get(key: string): unknown;
  update(key: string, value: unknown): PromiseLike<void>;
}
export function checkoutKey(project: string): string {
  return createHash('sha256').update(project).digest('hex');
}
function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}
function capacity(
  value: unknown,
): { remaining: number; capacity: number } | undefined {
  const row = recordOf(value);
  if (
    !row ||
    !integer(row.remaining) ||
    !integer(row.capacity) ||
    row.capacity <= 0
  )
    return undefined;
  return { remaining: row.remaining, capacity: row.capacity };
}
export function validFirmware(value: unknown): FirmwareMetrics | undefined {
  const row = recordOf(value),
    free = capacity(value);
  if (
    !row ||
    !free ||
    !integer(row.image) ||
    !integer(row.minimum) ||
    row.image <= 0 ||
    row.minimum <= 0 ||
    row.minimum > free.capacity ||
    free.capacity - row.image !== free.remaining
  )
    return undefined;
  return { ...free, image: row.image, minimum: row.minimum };
}
export function validDiram(value: unknown): DiramMetrics | undefined {
  const row = recordOf(value),
    free = capacity(value);
  if (
    !row ||
    !free ||
    !integer(row.used) ||
    row.used < 0 ||
    free.remaining < 0 ||
    free.capacity - row.used !== free.remaining
  )
    return undefined;
  return { ...free, used: row.used };
}
function status(value: unknown): value is Status {
  return (
    value === 'passed' ||
    value === 'failed' ||
    value === 'cancelled' ||
    value === 'unavailable'
  );
}
function identity(
  row: Record<string, unknown>,
): row is Record<string, unknown> &
  Pick<HistoryEntry, 'checkout' | 'profile' | 'status' | 'time'> {
  return (
    typeof row.checkout === 'string' &&
    /^[a-f0-9]{64}$/.test(row.checkout) &&
    isFirmwareProfile(row.profile) &&
    status(row.status) &&
    integer(row.time) &&
    row.time >= 0 &&
    row.time <= 8640000000000000
  );
}
function successfulConfig(
  status: Status,
  value: unknown,
): { config?: ConfigValues } {
  const config = status === 'passed' ? validConfig(value) : undefined;
  return config ? { config } : {};
}
function sanitize(value: unknown): HistoryEntry | undefined {
  const row = recordOf(value);
  if (!row || !identity(row)) return undefined;
  const { checkout, profile, status, time } = row;
  const firmware = validFirmware(row.firmware),
    diram = validDiram(row.diram);
  const memory = consistentMemorySections(
    validMemorySections(row.memory),
    diram,
  );
  const measured = status === 'passed' || status === 'failed';

  return {
    checkout,
    profile,
    status,
    time,
    ...(measured && firmware ? { firmware } : {}),
    ...(measured && diram ? { diram } : {}),
    ...(measured && memory ? { memory } : {}),
    ...successfulConfig(status, row.config),
  };
}
function bounded(values: readonly HistoryEntry[]): HistoryEntry[] {
  const counts = new Map<string, number>(),
    kept: HistoryEntry[] = [];
  for (const entry of values) {
    const key = entry.checkout + ':' + entry.profile,
      count = counts.get(key) ?? 0;
    if (count >= profileLimit) continue;
    counts.set(key, count + 1);
    kept.push(entry);
    if (kept.length === historyLimit) break;
  }
  return kept;
}
export function restoreHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  // Incoming storage is untrusted. Never scan an unbounded payload.
  return bounded(
    value
      .slice(0, historyLimit)
      .map(sanitize)
      .filter((entry): entry is HistoryEntry => entry !== undefined),
  );
}
export type Comparison = {
  newest: HistoryEntry;
  previous: HistoryEntry;
  flash?: { image: number; remaining: number; capacity: number };
  diram?: { used: number; remaining: number; capacity: number };
};
function compareDiram(
  a: DiramMetrics | undefined,
  b: DiramMetrics | undefined,
): Comparison['diram'] {
  if (!a || !b || a.capacity !== b.capacity) return undefined;
  return {
    used: a.used - b.used,
    remaining: a.remaining - b.remaining,
    capacity: a.capacity,
  };
}
export function compareHistory(
  entries: readonly HistoryEntry[],
): Comparison | undefined {
  const eligible = entries.filter(
    (entry) => entry.status === 'passed' && entry.firmware !== undefined,
  );
  const [newest, previous] = eligible;
  if (!newest || !previous || !newest.firmware || !previous.firmware)
    return undefined;
  if (
    newest.checkout !== previous.checkout ||
    newest.profile !== previous.profile
  )
    return undefined;
  const result: Comparison = { newest, previous };
  const a = newest.firmware,
    b = previous.firmware;
  if (a.capacity === b.capacity)
    result.flash = {
      image: a.image - b.image,
      remaining: a.remaining - b.remaining,
      capacity: a.capacity,
    };
  const diram = compareDiram(newest.diram, previous.diram);
  if (diram) result.diram = diram;
  return result;
}
export class FirmwareHistory {
  private entries: HistoryEntry[];
  private pending: Promise<void> = Promise.resolve();
  constructor(private readonly storage?: HistoryStorage) {
    this.entries = restoreHistory(storage?.get(historyKey));
  }
  list(project: string, profile: FirmwareProfile): readonly HistoryEntry[] {
    const key = checkoutKey(project);
    return this.entries.filter(
      (entry) => entry.checkout === key && entry.profile === profile,
    );
  }
  add(record: BuildRecord, time = Date.now()): void {
    if (!isFirmwareProfile(record.operation) || record.status === 'running')
      return;
    const entry = sanitize({
      checkout: checkoutKey(record.project),
      profile: record.operation,
      status: record.status,
      time,
      firmware: record.firmware,
      diram: record.diram,
      memory: record.memory,
      config: record.config,
    });
    if (!entry) return;
    this.entries = bounded([entry, ...this.entries]);
    this.save();
  }
  clear(project: string): void {
    const key = checkoutKey(project);
    this.entries = this.entries.filter((entry) => entry.checkout !== key);
    this.save();
  }
  private save(): void {
    const snapshot = [...this.entries];
    this.pending = this.pending
      .then(async () => {
        await this.storage?.update(historyKey, snapshot);
      })
      .catch(() => undefined);
  }
}
