import { execFileSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { observeSource } from '../src/build/buildSource';
import {
  advVersion,
  archiveLimit,
  FirmwareArchive,
} from '../src/build/firmwareArchive';
import { sha256 } from '../src/setup/artifact';
import { budget, image } from './support/firmware';

let root: string;
let storage: string;
let result: string;
let archive: FirmwareArchive;
const project = 'file:synthetic';
const source = { commit: 'a'.repeat(40), clean: true };
const bytes = image();
const firmware = budget(bytes);

beforeEach(async () => {
  root = await mkdtemp(
    join(await realpath(tmpdir()), 'studio-firmware-fixture-'),
  );
  storage = join(root, 'storage');
  result = join(root, 'result');
  await mkdir(result);
  await writeFile(join(result, 'application.bin'), bytes);
  archive = new FirmwareArchive(storage);
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function capture(profile: 'interactive' | 'smoke' = 'interactive') {
  return archive.capture({
    project,
    profile,
    result,
    firmware,
    before: source,
    after: source,
  });
}

async function entry() {
  const value = (await archive.list(project)).entries[0];
  if (!value) throw new Error('Expected archived application');
  return value;
}

it('keeps exact copied app bytes and real descriptor/version, persists across restart, scopes to checkout', async () => {
  expect(await capture()).toBe('saved');
  archive = new FirmwareArchive(storage);
  const saved = await entry();
  expect(saved).toMatchObject({
    profile: 'interactive',
    status: 'passed',
    version: 'synthetic-1',
    bytes: bytes.length,
    sha256: sha256(bytes),
    commit: source.commit,
    source: 'clean-at-boundaries',
  });
  const verified = await archive.verify(project, saved);
  expect(verified.state).toBe('verified');
  if (verified.state === 'verified')
    expect(await readFile(verified.path)).toEqual(bytes);
  expect(await readFile(join(result, 'application.bin'))).toEqual(bytes);
  expect((await archive.list('other')).entries).toEqual([]);
  expect(await archive.verify('other', saved)).toEqual({ state: 'invalid' });
  expect(await archive.remove('other', saved.id)).toBe(false);
  expect(await archive.remove(project, saved.id)).toBe(true);
  expect((await archive.list(project)).entries).toEqual([]);
  expect(await readFile(join(result, 'application.bin'))).toEqual(bytes);
});

it('fails verification after tampering, disappearance or invalid metadata and refuses traversal', async () => {
  await capture();
  const saved = await entry();
  const dir = join(storage, 'firmware-v1', saved.id);
  const bin = join(dir, 'application.bin');
  await writeFile(bin, image('tampered'));
  expect(await archive.verify(project, saved)).toEqual({ state: 'invalid' });
  await rm(bin);
  expect(await archive.verify(project, saved)).toEqual({ state: 'invalid' });
  expect(await archive.remove(project, '../result')).toBe(false);
  // Missing image does not prevent explicit deletion of the intact metadata.
  expect(await archive.remove(project, saved.id)).toBe(true);
  expect(await capture()).toBe('saved');
  const second = await entry();
  await writeFile(
    join(storage, 'firmware-v1', second.id, 'manifest.json'),
    '{malformed',
  );
  expect(await archive.list(project)).toMatchObject({
    entries: [],
    unavailable: 1,
  });
  expect(await archive.remove(project, second.id)).toBe(false);
  expect(await archive.verify(project, second)).toEqual({ state: 'invalid' });
});

it('does not archive invalid build budget, wrong app descriptor, corrupted image, missing BIN or unavailable storage', async () => {
  expect(
    await new FirmwareArchive().capture({
      project,
      profile: 'smoke',
      result,
      firmware,
    }),
  ).toBe('unavailable');
  expect(
    await archive.capture({
      project,
      profile: 'smoke',
      result,
      firmware: { ...firmware, image: firmware.image + 1 },
    }),
  ).toBe('invalid');
  const wrong = image('1', 'unrelated');
  await writeFile(join(result, 'application.bin'), wrong);
  expect(await capture()).toBe('invalid');
  const corrupt = Buffer.from(bytes);
  corrupt[160] = 1;
  await writeFile(join(result, 'application.bin'), corrupt);
  expect(await capture()).toBe('invalid');
  await rm(join(result, 'application.bin'));
  expect(await capture()).toBe('invalid');
  expect(await readdir(join(storage, 'firmware-v1'))).toEqual([]);
  expect(advVersion(Buffer.alloc(10))).toBeUndefined();
  expect(advVersion(image('bad/path'))).toBeUndefined();
});

it('retains old builds, distinguishes dirty/changed/unavailable source and enforces a global workspace count under concurrency', async () => {
  await archive.capture({
    project,
    profile: 'interactive',
    result,
    firmware,
    before: source,
    after: { ...source, clean: false },
  });
  await archive.capture({ project, profile: 'smoke', result, firmware });
  const rows = (await archive.list(project)).entries;
  expect(rows).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        source: 'dirty-or-changed',
        commit: source.commit,
      }),
      expect.objectContaining({ source: 'unavailable' }),
    ]),
  );
  const outcomes = await Promise.all(
    Array.from({ length: archiveLimit }, () => capture('smoke')),
  );
  expect(outcomes.filter((state) => state === 'saved')).toHaveLength(
    archiveLimit - 2,
  );
  expect(outcomes.filter((state) => state === 'full')).toHaveLength(2);
  expect(await archive.list(project)).toMatchObject({
    full: true,
  });
  expect((await archive.list(project)).entries).toHaveLength(archiveLimit);
});

it('does not follow a linked archive entry or overwrite the referenced directory', async () => {
  await capture();
  const saved = await entry();
  const external = join(root, 'outside');
  await mkdir(external);
  await writeFile(join(external, 'application.bin'), bytes);
  await rm(join(storage, 'firmware-v1', saved.id), { recursive: true });
  await symlink(external, join(storage, 'firmware-v1', saved.id), 'junction');
  expect(await archive.verify(project, saved)).toEqual({ state: 'invalid' });
  expect(await archive.remove(project, saved.id)).toBe(false);
  expect(await readFile(join(external, 'application.bin'))).toEqual(bytes);
});

it('observes source revision and dirty status without guessing a commit when Git is unavailable', async () => {
  expect(await observeSource(root)).toBeUndefined();
  const git = (...args: string[]) =>
    execFileSync('git', ['-C', root, ...args], { windowsHide: true });
  git('init');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '--allow-empty',
    '-m',
    'fixture',
  );
  const initial = await observeSource(root);
  expect(initial?.commit).toMatch(/^[a-f0-9]{40}$/);
  // result fixture is untracked, so never claim a clean source revision.
  expect(initial?.clean).toBe(false);
  git('add', 'result/application.bin');
  git(
    '-c',
    'user.name=Fixture',
    '-c',
    'user.email=fixture@example.invalid',
    'commit',
    '-m',
    'fixture binary',
  );
  expect(await observeSource(root)).toMatchObject({ clean: true });
});

it('retains exact recorded partition metrics, supports legacy entries and rejects inconsistent metadata', async () => {
  await capture();
  const saved = await entry();
  expect(saved.firmware).toEqual(firmware);
  const path = join(storage, 'firmware-v1', saved.id, 'manifest.json');
  const legacy = { ...saved };
  delete legacy.firmware;
  await writeFile(path, JSON.stringify(legacy));
  const historical = await entry();
  expect(historical.firmware).toBeUndefined();
  expect((await archive.verify(project, historical)).state).toBe('verified');
  await writeFile(
    path,
    JSON.stringify({ ...saved, firmware: { ...firmware, remaining: 1 } }),
  );
  expect((await archive.list(project)).entries).toHaveLength(0);
  expect((await archive.verify(project, saved)).state).toBe('invalid');
});
