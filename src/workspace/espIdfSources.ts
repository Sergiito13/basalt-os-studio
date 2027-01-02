import type { Stats } from 'node:fs';
import { lstat, open, realpath } from 'node:fs/promises';
import { join } from 'node:path';

import type { ConfigValues, FirmwareProfile } from '../core/buildTypes';
import {
  compareProfiles,
  configLimit,
  parseConfig,
  profileOverrides,
} from '../core/espIdfConfig';
import { fixedPathStatus } from './fixedPaths';
import { readSdkPin, type SdkPin } from './sdkPin';

export type EspIdfEvidence = {
  defaults?: ConfigValues;
  sdk?: SdkPin;
  profiles: Partial<Record<FirmwareProfile, ConfigValues>>;
  generated?: ConfigValues;
};
type ConfigSource = 'defaults' | 'generated' | 'workflow';
const paths: Record<ConfigSource, readonly string[]> = {
  defaults: ['firmware', 'cardputer-adv', 'sdkconfig.defaults'],
  generated: ['firmware', 'cardputer-adv', 'sdkconfig'],
  workflow: ['tools', 'check-cardputer.sh'],
};

function sameFile(a: Stats, b: Stats): boolean {
  return a.dev === b.dev && a.ino === b.ino;
}
async function readBounded(path: string): Promise<string | undefined> {
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink() || before.size > configLimit)
    return undefined;
  const file = await open(path, 'r');
  try {
    const current = await file.stat();
    if (
      !current.isFile() ||
      current.size > configLimit ||
      !sameFile(before, current)
    )
      return undefined;
    const buffer = Buffer.alloc(configLimit + 1);
    const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
    const after = await file.stat();
    if (
      bytesRead !== current.size ||
      after.size !== current.size ||
      after.mtimeMs !== current.mtimeMs
    )
      return undefined;
    return new TextDecoder('utf-8', { fatal: true }).decode(
      buffer.subarray(0, bytesRead),
    );
  } finally {
    await file.close();
  }
}
/** Fixed local files only, no recursion, no code execution or symlink traversal. */
async function source(
  root: string,
  name: ConfigSource,
): Promise<string | undefined> {
  try {
    const canonical = await realpath(root);
    const parts = paths[name];
    if ((await fixedPathStatus(canonical, parts)) !== 'present')
      return undefined;
    const path = join(canonical, ...parts);

    const text = await readBounded(path);
    return (await fixedPathStatus(canonical, parts)) === 'present'
      ? text
      : undefined;
  } catch {
    return undefined;
  }
}

export async function inspectEspIdf(root: string): Promise<EspIdfEvidence> {
  const [base, workflow, local, sdk] = await Promise.all([
    source(root, 'defaults'),
    source(root, 'workflow'),
    source(root, 'generated'),
    readSdkPin(root),
  ]);
  const defaults = base === undefined ? undefined : parseConfig(base);
  const generated = local === undefined ? undefined : parseConfig(local);
  return {
    ...(defaults ? { defaults } : {}),
    ...(sdk.kind === 'ready' ? { sdk: sdk.pin } : {}),
    profiles: compareProfiles(
      defaults,
      workflow === undefined ? undefined : profileOverrides(workflow),
    ),
    ...(generated ? { generated } : {}),
  };
}
