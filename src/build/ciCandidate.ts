import { lstat, readdir, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative } from 'node:path';
import { TextDecoder } from 'node:util';

import {
  type FirmwareProfile,
  isFirmwareProfile,
  recordOf,
} from '../core/buildTypes';
import { readLocalBytes, sha256 } from '../setup/artifact';

export const candidateLicense = 'BMI270-config-LICENSE.txt';
export const candidateLicenseHash =
  'ac432a39cce59059285fecc364cde65736a867541fb030dc8a517c414b087def';
export const candidateManifestName = 'candidate-manifest.json';
const indexDigest =
  'sha256:aa17bee083eb2dddc80b9e42303da1b37c2339cec539fcb38ebf32c5c3e5cafe';
const linuxAmd64Digest =
  'sha256:0c586ef0d297a8f38ff30a7e43916173599c185733d1300c32fe4ed3d2078e6b';
export const candidateSdk = {
  basis: 'candidate-manifest',
  version: '5.5.7',
  indexDigest,
  linuxAmd64Digest,
} as const;
export type CandidateSdk = typeof candidateSdk;
export const candidateLayout = [
  { name: 'bootloader.bin', address: 0, limit: 0x8000 },
  { name: 'partition-table.bin', address: 0x8000, limit: 0x1000 },
  { name: 'application.bin', address: 0x10000, limit: 0x280000 - 32768 },
] as const;
type FileRow = { name: string; address: number; bytes: number; sha256: string };
export type CandidateManifest = {
  commit: string;
  variant: FirmwareProfile;
  flashMode: string;
  flashFreq: string;
  files: FileRow[];
};
const rootKeys = [
  'schemaVersion',
  'commit',
  'variant',
  'sdkVersion',
  'sdkIndexDigest',
  'sdkLinuxAmd64Digest',
  'chip',
  'flashBytes',
  'flashMode',
  'flashFreq',
  'factoryCapacity',
  'files',
];
function keys(row: Record<string, unknown>, expected: string[]): boolean {
  return (
    Object.keys(row).length === expected.length &&
    expected.every((key) => Object.hasOwn(row, key))
  );
}
function hash(value: unknown, length: 40 | 64): value is string {
  return (
    typeof value === 'string' &&
    value.length === length &&
    /^[a-f0-9]+$/.test(value)
  );
}
function boundedSize(value: unknown, limit: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= limit
  );
}
function fileRow(input: unknown, index: number): FileRow | undefined {
  const row = recordOf(input),
    item = candidateLayout[index];
  if (!row || !item || !keys(row, ['name', 'address', 'bytes', 'sha256']))
    return;
  if (
    row.name !== item.name ||
    row.address !== item.address ||
    !boundedSize(row.bytes, item.limit) ||
    !hash(row.sha256, 64)
  )
    return;
  return {
    name: item.name,
    address: item.address,
    bytes: row.bytes,
    sha256: row.sha256,
  };
}
function rootValid(row: Record<string, unknown>): boolean {
  return (
    keys(row, rootKeys) &&
    row.schemaVersion === 1 &&
    row.sdkVersion === candidateSdk.version &&
    row.sdkIndexDigest === indexDigest &&
    row.sdkLinuxAmd64Digest === linuxAmd64Digest &&
    row.chip === 'esp32s3' &&
    row.flashBytes === 8388608 &&
    row.factoryCapacity === 0x280000
  );
}
function flashSettings(row: Record<string, unknown>) {
  if (
    typeof row.flashMode !== 'string' ||
    !['dio', 'dout', 'qio', 'qout'].includes(row.flashMode) ||
    typeof row.flashFreq !== 'string' ||
    !['20m', '26m', '40m', '80m'].includes(row.flashFreq)
  )
    return;
  return { flashMode: row.flashMode, flashFreq: row.flashFreq };
}
function parseRows(
  row: Record<string, unknown>,
): CandidateManifest | undefined {
  if (
    !rootValid(row) ||
    !hash(row.commit, 40) ||
    !isFirmwareProfile(row.variant)
  )
    return;
  const settings = flashSettings(row);
  if (!settings || !Array.isArray(row.files) || row.files.length !== 3) return;
  const files = row.files.map(fileRow);
  if (files.some((item) => !item)) return;
  return {
    commit: row.commit,
    variant: row.variant,
    ...settings,
    files: files as FileRow[],
  };
}
export function parseCandidate(bytes: Buffer): CandidateManifest | undefined {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Only a fixed ASCII schema: reject escaped keys/values and duplicate keys.
    if (
      bytes.length > 4096 ||
      text.includes('\\') ||
      text.match(/"[A-Za-z0-9]+"\s*:/g)?.length !== 24
    )
      return;
    const row = recordOf(JSON.parse(text));
    return row ? parseRows(row) : undefined;
  } catch {
    return;
  }
}
export async function candidateRead(
  folder: string,
  name: string,
  limit: number,
) {
  try {
    const path = join(folder, name);
    if (relative(folder, await realpath(path)) !== name) return;
    return await readLocalBytes(path, limit);
  } catch {
    return;
  }
}
async function validFolder(folder: string) {
  if (!isAbsolute(folder) || folder.startsWith('\\\\')) return;
  const stat = await lstat(folder);
  if (
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    (await realpath(folder)) !== folder
  )
    return false;
  const names = await readdir(folder);
  if (
    names.length !== 5 ||
    ![
      'manifest.json',
      candidateLicense,
      ...candidateLayout.map((item) => item.name),
    ].every((name) => names.includes(name))
  )
    return false;
  return true;
}
export async function readCandidate(folder: string) {
  if (!(await validFolder(folder))) return;
  const raw = await candidateRead(folder, 'manifest.json', 4096);
  const license = await candidateRead(folder, candidateLicense, 4096);
  if (!raw || !license || sha256(license) !== candidateLicenseHash) return;
  const manifest = parseCandidate(raw);
  if (!manifest) return;
  const parts = await Promise.all(
    candidateLayout.map((item) => candidateRead(folder, item.name, item.limit)),
  );
  if (
    !parts.every(
      (part, index) =>
        part &&
        part.length === manifest.files[index]?.bytes &&
        sha256(part) === manifest.files[index]?.sha256,
    )
  )
    return;
  const [bootloader, partition, application] = parts;
  if (!bootloader || !partition || !application) return;
  return {
    raw,
    license,
    manifest,
    parts: { bootloader, partition, application },
  };
}
