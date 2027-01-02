import { lstat, realpath } from 'node:fs/promises';
import { join } from 'node:path';

import { recordOf } from '../core/buildTypes';
import { readLocalBytes } from '../setup/artifact';
import { fixedPathStatus } from './fixedPaths';

export const repository = 'espressif/idf';
export const legacyIndex =
  'sha256:b9f2d6ea1c19e0c9f7959bdb74a9e3c775642f9d0f3b841937c5fa3363db892b';
export const index557 =
  'sha256:aa17bee083eb2dddc80b9e42303da1b37c2339cec539fcb38ebf32c5c3e5cafe';
export const amd64557 =
  'sha256:0c586ef0d297a8f38ff30a7e43916173599c185733d1300c32fe4ed3d2078e6b';
export type SdkPin = {
  version: string;
  indexDigest: string;
  linuxAmd64Digest?: string;
  source: 'manifest' | 'legacy-5.5.4';
};
export type SdkDeclaration =
  { kind: 'ready'; pin: SdkPin } | { kind: 'missing' | 'invalid' };
const parts = ['firmware', 'cardputer-adv', 'sdk-pin.json'];
const main = ['firmware', 'cardputer-adv', 'main', 'main.cpp'];
const workflow = ['.github', 'workflows', 'cardputer-adv.yml'];
const keys = [
  'schemaVersion',
  'version',
  'repository',
  'indexDigest',
  'linuxAmd64Digest',
];
const digest = /^sha256:[a-f0-9]{64}$/;
const version = /^5\.5\.(?:0|[1-9][0-9]{0,2})$/;
export const sdkPinLimit = 4096;

function knownPair(v: string, index: string, platform: string): boolean {
  if (v === '5.5.7') return index === index557 && platform === amd64557;
  // 5.5.4 remains available only through the verified historical declaration.
  return (
    Number(v.split('.')[2]) > 7 &&
    ![legacyIndex, index557, amd64557].some(
      (known) => known === index || known === platform,
    )
  );
}
function hasCanonicalKeys(text: string): boolean {
  if (Buffer.byteLength(text, 'utf8') > sdkPinLimit || /[\\\0]/.test(text))
    return false;
  const names = [...text.matchAll(/"([A-Za-z][A-Za-z0-9]*)"\s*:/g)].map(
    (match) => match[1],
  );
  return (
    names.length === keys.length &&
    keys.every((key) => names.includes(key)) &&
    /"schemaVersion"\s*:\s*1\s*[,}]/.test(text)
  );
}
function strictObject(text: string): Record<string, unknown> | undefined {
  if (!hasCanonicalKeys(text)) return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    const row = recordOf(parsed);
    return row &&
      Object.keys(row).length === keys.length &&
      keys.every((key) => Object.hasOwn(row, key))
      ? row
      : undefined;
  } catch {
    return undefined;
  }
}
function validDigests(v: string, index: string, platform: string): boolean {
  return (
    version.test(v) &&
    digest.test(index) &&
    digest.test(platform) &&
    index !== platform &&
    knownPair(v, index, platform)
  );
}
export function parseSdkPin(text: string): SdkPin | undefined {
  const row = strictObject(text);
  if (!row || row.schemaVersion !== 1 || row.repository !== repository)
    return undefined;
  const { version: v, indexDigest: index, linuxAmd64Digest: platform } = row;
  if (
    typeof v !== 'string' ||
    typeof index !== 'string' ||
    typeof platform !== 'string'
  )
    return undefined;
  if (!validDigests(v, index, platform)) return undefined;
  return {
    version: v,
    indexDigest: index,
    linuxAmd64Digest: platform,
    source: 'manifest',
  };
}
export function sameSdkPin(a: SdkPin, b: SdkPin): boolean {
  return (
    a.version === b.version &&
    a.indexDigest === b.indexDigest &&
    a.linuxAmd64Digest === b.linuxAmd64Digest &&
    a.source === b.source
  );
}
export async function sdkPinStillMatches(
  root: string,
  expected: SdkPin,
): Promise<boolean> {
  const current = await readSdkPin(root);
  return current.kind === 'ready' && sameSdkPin(current.pin, expected);
}
export function sdkReference(d: string): string | undefined {
  return digest.test(d) ? repository + '@' + d : undefined;
}
export function isSdkReference(ref: string): boolean {
  return /^espressif\/idf@sha256:[a-f0-9]{64}$/.test(ref);
}

async function fixedText(
  root: string,
  path: readonly string[],
  limit: number,
): Promise<string | undefined> {
  if ((await fixedPathStatus(root, path)) !== 'present') return undefined;
  const data = await readLocalBytes(join(root, ...path), limit);
  if (!data || (await fixedPathStatus(root, path)) !== 'present')
    return undefined;
  return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
    data,
  );
}
function guardVersion(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const lines = text
    .split(/\r?\n/)
    .filter((line) => /static_assert\(ESP_IDF_VERSION\s*==/.test(line));
  if (lines.length !== 1) return undefined;
  const match =
    /^static_assert\(ESP_IDF_VERSION == ESP_IDF_VERSION_VAL\((5), (5), (0|[1-9][0-9]{0,2})\), "Use ESP-IDF (5\.5\.(?:0|[1-9][0-9]{0,2}))"\);$/.exec(
      lines[0] ?? '',
    );
  return match && [match[1], match[2], match[3]].join('.') === match[4]
    ? match[4]
    : undefined;
}
async function historical(root: string): Promise<SdkDeclaration> {
  const [ci, source] = await Promise.all([
    fixedText(root, workflow, 64 * 1024),
    fixedText(root, main, 128 * 1024),
  ]);
  if (!ci || !source) return { kind: 'missing' };
  const commands = ci.split(/\r?\n/).map((line) => line.trim());
  if (
    !commands.includes('docker pull "$image"') ||
    !commands.includes('docker run --rm --pull=never --network none \\')
  )
    return { kind: 'invalid' };
  // Recognize only the exact old immutable declaration and its matching C++ guard.
  const assignments = ci
    .split(/\r?\n/)
    .filter((line) => /^\s*image\s*=/.test(line));
  if (
    assignments.length !== 1 ||
    assignments[0]?.trim() !== `image="${repository}@${legacyIndex}"` ||
    guardVersion(source) !== '5.5.4'
  )
    return { kind: 'invalid' };
  return {
    kind: 'ready',
    pin: { version: '5.5.4', indexDigest: legacyIndex, source: 'legacy-5.5.4' },
  };
}
export async function readSdkPin(root: string): Promise<SdkDeclaration> {
  try {
    const entry = await lstat(root);
    if (!entry.isDirectory() || entry.isSymbolicLink())
      return { kind: 'invalid' };
    const canonical = await realpath(root);
    const state = await fixedPathStatus(canonical, parts);
    if (state === 'missing') {
      const legacy = await historical(canonical);
      return (await fixedPathStatus(canonical, parts)) === 'missing'
        ? legacy
        : { kind: 'invalid' };
    }
    if (state !== 'present') return { kind: 'invalid' };
    const text = await fixedText(canonical, parts, sdkPinLimit);
    const pin = text ? parseSdkPin(text) : undefined;
    if (
      !pin ||
      guardVersion(await fixedText(canonical, main, 128 * 1024)) !== pin.version
    )
      return { kind: 'invalid' };
    return { kind: 'ready', pin };
  } catch {
    return { kind: 'invalid' };
  }
}
