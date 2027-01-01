import { createHash } from 'node:crypto';
import type { Stats } from 'node:fs';
import { lstat, open } from 'node:fs/promises';
import { join } from 'node:path';

import { fixedPathStatus } from '../workspace/fixedPaths';

export const artifactParts = [
  'firmware',
  'cardputer-adv',
  'build',
  'basalt_cardputer_adv.bin',
] as const;
export const maxArtifactBytes = 8 * 1024 * 1024;
type Integrity =
  | 'valid image checksum'
  | 'valid image checksum and embedded SHA-256'
  | 'invalid or unsupported ESP32-S3 image';
export type Artifact =
  | { state: 'missing' | 'unavailable' }
  | { state: 'observed'; bytes: number; sha256: string; integrity: Integrity };

export function sha256(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function headerValid(bytes: Buffer): boolean {
  return (
    bytes.length >= 24 &&
    bytes[0] === 0xe9 &&
    bytes.readUInt8(1) >= 1 &&
    bytes.readUInt8(1) <= 16 &&
    bytes.readUInt16LE(12) === 9 &&
    (bytes[23] === 0 || bytes[23] === 1)
  );
}

/** ESP image segment boundaries and checksum: no execution, device or flash access. */
function segments(
  bytes: Buffer,
): { end: number; checksum: number } | undefined {
  let end = 24,
    checksum = 0xef;
  for (let i = 0; i < bytes.readUInt8(1); i++) {
    if (end + 8 > bytes.length) return undefined;
    const size = bytes.readUInt32LE(end + 4);
    end += 8;
    if (size > bytes.length - end) return undefined;
    for (const byte of bytes.subarray(end, end + size)) checksum ^= byte;
    end += size;
  }
  return { end: Math.ceil((end + 1) / 16) * 16, checksum };
}

export function inspectImage(bytes: Buffer): Integrity {
  const invalid = 'invalid or unsupported ESP32-S3 image';
  if (!headerValid(bytes)) return invalid;
  const layout = segments(bytes);
  if (!layout || bytes[layout.end - 1] !== layout.checksum) return invalid;
  if (bytes[23] === 0)
    return bytes.length === layout.end ? 'valid image checksum' : invalid;
  if (bytes.length !== layout.end + 32) return invalid;
  return sha256(bytes.subarray(0, layout.end)) ===
    bytes.subarray(layout.end).toString('hex')
    ? 'valid image checksum and embedded SHA-256'
    : invalid;
}

function sameFile(previous: Stats, current: Stats): boolean {
  return (
    current.isFile() &&
    current.size === previous.size &&
    current.ino === previous.ino &&
    current.dev === previous.dev &&
    current.mtimeMs === previous.mtimeMs
  );
}

export async function readLocalBytes(
  path: string,
  limit: number,
): Promise<Buffer | undefined> {
  const initial = await lstat(path);
  if (!initial.isFile() || initial.size <= 0 || initial.size > limit)
    return undefined;
  const handle = await open(path, 'r');
  try {
    const current = await handle.stat();
    if (!sameFile(initial, current)) return undefined;
    const buffer = Buffer.alloc(initial.size + 1);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    if (bytesRead !== initial.size || !sameFile(current, await handle.stat()))
      return undefined;
    return buffer.subarray(0, bytesRead);
  } finally {
    await handle.close();
  }
}

export async function readArtifact(root: string): Promise<Artifact> {
  const path = join(root, ...artifactParts);
  try {
    const state = await fixedPathStatus(root, artifactParts);
    if (state !== 'present') return { state };
    const bytes = await readLocalBytes(path, maxArtifactBytes);
    if (!bytes) return { state: 'unavailable' };
    return {
      state: 'observed',
      bytes: bytes.length,
      sha256: sha256(bytes),
      integrity: inspectImage(bytes),
    };
  } catch (error) {
    return {
      state:
        error instanceof Error && 'code' in error && error.code === 'ENOENT'
          ? 'missing'
          : 'unavailable',
    };
  }
}
