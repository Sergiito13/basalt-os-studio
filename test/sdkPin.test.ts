import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { planBuild } from '../src/build/buildPlan';
import { cleanupResult } from '../src/build/buildResults';
import { observeSdkImage, validateImage } from '../src/build/sdkImage';
import { parseSdkPin, readSdkPin, sdkPinLimit } from '../src/workspace/sdkPin';
import {
  fixtureDocker,
  fixtureId,
  legacyDigest,
  metadata,
  pinPath,
  platform557,
  ref557,
  sdkFixture,
  sdkPin557,
} from './support/sdk';
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'studio-sdk-pin-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});
it('validates the known 5.5.7 tuple and a future stable lock without changing Studio', () => {
  expect(parseSdkPin(JSON.stringify(sdkPin557))).toMatchObject({
    version: '5.5.7',
    source: 'manifest',
  });
  const future = {
    ...sdkPin557,
    version: '5.5.8',
    indexDigest: 'sha256:' + '1'.repeat(64),
    linuxAmd64Digest: 'sha256:' + '2'.repeat(64),
  };
  expect(parseSdkPin(JSON.stringify(future))).toMatchObject({
    version: '5.5.8',
    indexDigest: future.indexDigest,
  });
  expect(
    parseSdkPin(
      JSON.stringify({ ...future, indexDigest: sdkPin557.indexDigest }),
    ),
  ).toBeUndefined();
});
it('rejects unknown registries, malformed, duplicate or untrusted known pin values', () => {
  const samples = [
    '{',
    JSON.stringify({ ...sdkPin557, repository: 'attacker/espressif/idf' }),
    JSON.stringify({ ...sdkPin557, version: '5.5.7;run' }),
    JSON.stringify({ ...sdkPin557, indexDigest: 'sha256:' + '0'.repeat(64) }),
    JSON.stringify({ ...sdkPin557, linuxAmd64Digest: sdkPin557.indexDigest }),
    JSON.stringify({ ...sdkPin557, extra: 'value' }),
    JSON.stringify({ ...sdkPin557, '0': 'unknown' }),
    JSON.stringify({ ...sdkPin557, schemaVersion: 2 }),
    JSON.stringify(sdkPin557).replace(
      '"schemaVersion":1',
      '"schemaVersion":1.0',
    ),
    JSON.stringify(sdkPin557).replace(
      '"version":"5.5.7"',
      '"version":"5.5.7","version":"5.5.7"',
    ),
    JSON.stringify(sdkPin557).replace('"version"', '"vers\\u0069on"'),
    ' '.repeat(sdkPinLimit + 1) + JSON.stringify(sdkPin557),
  ];
  for (const sample of samples) expect(parseSdkPin(sample)).toBeUndefined();
});
it('accepts legacy only with exact CI pin and compiler guard, never with an invalid manifest present', async () => {
  expect(await readSdkPin(root)).toEqual({ kind: 'missing' });
  await sdkFixture(root, '5.5.4');
  expect(await readSdkPin(root)).toMatchObject({
    kind: 'ready',
    pin: {
      version: '5.5.4',
      indexDigest: legacyDigest,
      source: 'legacy-5.5.4',
    },
  });
  await writeFile(pinPath(root), '{');
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
  await rm(pinPath(root));
  await writeFile(
    join(root, '.github', 'workflows', 'cardputer-adv.yml'),
    'image="espressif/idf:v5.5.4"',
  );
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
});
it('rejects foreign file types, malformed UTF-8, oversized files and inconsistent compiler guard', async () => {
  await sdkFixture(root);
  expect(await readSdkPin(root)).toMatchObject({
    kind: 'ready',
    pin: { version: '5.5.7' },
  });
  await writeFile(pinPath(root), Buffer.from([0xff, 0xff]));
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
  await writeFile(pinPath(root), 'x'.repeat(sdkPinLimit + 1));
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
  await rm(pinPath(root));
  await mkdir(pinPath(root));
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
  await rm(pinPath(root), { recursive: true });
  await sdkFixture(root);
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'main', 'main.cpp'),
    'static_assert(ESP_IDF_VERSION == ESP_IDF_VERSION_VAL(5, 5, 4), "Use ESP-IDF 5.5.4");',
  );
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
});
it('does not follow a linked declaration directory', async () => {
  const target = join(root, 'actual');
  await mkdir(target);
  await sdkFixture(target);
  await symlink(
    join(target, 'firmware'),
    join(root, 'firmware'),
    process.platform === 'win32' ? 'junction' : 'dir',
  );
  expect(await readSdkPin(root)).toEqual({ kind: 'invalid' });
});
it('requires exact official RepoDigest identity and Linux/amd64, not a local ID alone', () => {
  expect(validateImage(metadata(ref557), ref557)).toEqual({
    id: fixtureId,
    ref: ref557,
    platform: 'linux/amd64',
  });
  expect(validateImage(metadata('docker.io/' + ref557), ref557)).toBeDefined();
  for (const raw of [
    fixtureId,
    { ...metadata(ref557), architecture: 'arm64' },
    { ...metadata(ref557), os: 'windows' },
    metadata(platform557),
    metadata('other/' + ref557),
    { ...metadata(ref557), id: 'not-id' },
  ])
    expect(validateImage(raw, ref557)).toBeUndefined();
});
it('inspects only declared index then declared platform digest when unavailable and never falls back from mismatched identity', async () => {
  const pin = parseSdkPin(JSON.stringify(sdkPin557));
  if (!pin) throw Error('fixture invalid');
  const inspect = vi
    .fn()
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(metadata(platform557));
  expect(await observeSdkImage(pin, 'local', 'docker', inspect)).toMatchObject({
    kind: 'ready',
    image: { ref: platform557 },
  });
  expect(inspect.mock.calls).toEqual([
    ['local', ref557, 'docker'],
    ['local', platform557, 'docker'],
  ]);
  inspect
    .mockClear()
    .mockResolvedValue({ ...metadata(ref557), architecture: 'arm64' });
  expect(await observeSdkImage(pin, 'local', 'docker', inspect)).toEqual({
    kind: 'mismatch',
  });
  expect(inspect).toHaveBeenCalledTimes(1);
});
it('plans known legacy firmware using verified immutable local ID without pulling', async () => {
  await sdkFixture(root, '5.5.4');
  await mkdir(join(root, 'tools'));
  await writeFile(join(root, 'tools', 'check-cardputer.sh'), 'fixture');
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  const inspect = vi.fn((_host: string, ref: string) =>
    Promise.resolve(metadata(ref)),
  );
  const plan = await planBuild(
    root,
    process.platform,
    'interactive',
    inspect,
    fixtureDocker,
  );
  if (plan.kind !== 'ready' || !plan.result)
    throw Error('expected legacy plan');
  try {
    expect(plan.args).toContain(fixtureId);
    expect(plan.args).toContain('--pull=never');
    expect(plan.args).toContain('linux/amd64');
    expect(inspect).toHaveBeenCalledWith(
      expect.any(String),
      `espressif/idf@${legacyDigest}`,
      'docker',
    );
  } finally {
    await cleanupResult(plan.result);
  }
});

it('requires the index for a future project lock until its platform relationship is independently verified', async () => {
  const future = {
    ...sdkPin557,
    version: '5.5.8',
    indexDigest: 'sha256:' + '1'.repeat(64),
    linuxAmd64Digest: 'sha256:' + '2'.repeat(64),
  };
  const pin = parseSdkPin(JSON.stringify(future));
  if (!pin) throw Error('fixture');
  const inspect = vi.fn().mockResolvedValue(undefined);
  expect(await observeSdkImage(pin, 'local', 'docker', inspect)).toEqual({
    kind: 'missing',
  });
  expect(inspect.mock.calls).toEqual([
    ['local', 'espressif/idf@' + future.indexDigest, 'docker'],
  ]);
});
it('refuses to create a firmware plan if the pin changes during local image inspection', async () => {
  await sdkFixture(root);
  await mkdir(join(root, 'tools'));
  await writeFile(join(root, 'tools', 'check-cardputer.sh'), 'fixture');
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  const inspect = vi.fn(async (_host: string, ref: string) => {
    await writeFile(pinPath(root), '{');
    return metadata(ref);
  });
  const plan = await planBuild(
    root,
    process.platform,
    'interactive',
    inspect,
    fixtureDocker,
  );
  if (plan.kind === 'ready' && plan.result) await cleanupResult(plan.result);
  expect(plan.kind).toBe('unavailable');
  if (plan.kind === 'unavailable') expect(plan.reason).toContain('pin changed');
});
