export const storageBytes = 20;
export const storageStates = [
  'Unsupported',
  'Mounted',
  'Unavailable',
  'Ejected',
  'Cleanup pending',
] as const;
export const storageResults = [
  'OK',
  'Missing',
  'Not found',
  'Not a directory',
  'Is a directory',
  'Invalid',
  'Too long',
  'Too large',
  'I/O error',
  'Binary',
  'Already exists',
  'Read-only',
  'Full',
  'Write I/O error',
  'Not empty',
] as const;

export const storageCommands = [
  148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158,
] as const;
export type StorageCommand = (typeof storageCommands)[number];
export function isStorageCommand(value: unknown): value is StorageCommand {
  return (
    typeof value === 'number' && storageCommands.some((code) => code === value)
  );
}

export interface StorageSnapshot {
  readonly state: number;
  readonly managerState: number;
  readonly result: number;
  readonly present: boolean;
  readonly readFault: boolean;
  readonly metadataFault: boolean;
  readonly cleanupFault: boolean;
  readonly active: boolean;
  readonly confirming: boolean;
  readonly allowed: boolean;
  readonly total: number | null;
  readonly free: number | null;
}

type StorageFlags = Omit<StorageSnapshot, 'total' | 'free'>;
function validState(s: StorageFlags): boolean {
  return (
    s.state >= 1 &&
    s.state < storageStates.length &&
    s.result < storageResults.length &&
    (s.state !== 1 || s.present)
  );
}
function validManager(s: StorageFlags, valid: boolean): boolean {
  if (!s.active)
    return (
      s.managerState === 0 &&
      s.result === 0 &&
      !s.confirming &&
      !s.allowed &&
      !valid
    );
  return (
    s.managerState === s.state &&
    (!s.confirming || (s.allowed && s.state === 1))
  );
}
function validSpace(
  s: StorageFlags,
  valid: boolean,
  total: bigint,
  free: bigint,
): boolean {
  if (!valid) return total === 0n && free === 0n;
  return (
    s.state === 1 &&
    !s.metadataFault &&
    total > 0n &&
    total <= 64n * 1024n ** 3n &&
    free <= total
  );
}

export function decodeStorage(bytes: Buffer): StorageSnapshot {
  if (bytes.length !== storageBytes) throw new Error('Invalid storage trailer');
  const flags = bytes.readUInt8(1);
  const fields: StorageFlags = {
    state: bytes.readUInt8(0),
    managerState: bytes.readUInt8(2),
    result: bytes.readUInt8(3),
    present: Boolean(flags & 1),
    readFault: Boolean(flags & 2),
    metadataFault: Boolean(flags & 4),
    cleanupFault: Boolean(flags & 8),
    active: Boolean(flags & 16),
    confirming: Boolean(flags & 32),
    allowed: Boolean(flags & 64),
  };
  const valid = Boolean(flags & 128);
  const total = bytes.readBigUInt64LE(4);
  const free = bytes.readBigUInt64LE(12);
  if (
    !validState(fields) ||
    !validManager(fields, valid) ||
    !validSpace(fields, valid, total, free)
  )
    throw new Error('Invalid storage trailer');
  return {
    ...fields,
    total: valid ? Number(total) : null,
    free: valid ? Number(free) : null,
  };
}
