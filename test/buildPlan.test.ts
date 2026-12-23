import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { imageId, localDockerHost, planBuild } from '../src/build/buildPlan';
import { cleanupResult } from '../src/build/buildResults';
import { firmwareProfiles } from '../src/core/buildTypes';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'studio-build-fixture-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it('plans fixed capped host build and CTest with unique isolated report location', async () => {
  expect(await planBuild(root, process.platform, 'hostBuild')).toMatchObject({
    kind: 'ready',
    command: 'cmake',
    args: ['--build', '--preset', 'desktop-debug', '--parallel', '2'],
  });
  const tests = await planBuild(root, process.platform, 'hostTests');
  if (tests.kind !== 'ready' || !tests.result)
    throw new Error('Expected report directory');
  try {
    expect(tests.args).toEqual([
      '--preset',
      'desktop-debug',
      '--parallel',
      '2',
      '--output-junit',
      join(tests.result, 'tests.xml'),
    ]);
  } finally {
    await cleanupResult(tests.result);
  }
  expect(
    await planBuild('relative', process.platform, 'hostBuild'),
  ).toMatchObject({ kind: 'unavailable' });
});

it('requires a fixed workflow and cached image, without pulling or mounting a socket', async () => {
  const id = 'sha256:' + 'a'.repeat(64),
    inspect = vi.fn(() => Promise.resolve(id));
  const noWorkflow = await planBuild(root, 'win32', 'interactive', inspect);
  expect(noWorkflow.kind).toBe('unavailable');
  if (noWorkflow.kind === 'unavailable')
    expect(noWorkflow.reason).toContain('checkout');
  expect(inspect).not.toHaveBeenCalled();
  await mkdir(join(root, 'tools'));
  await writeFile(
    join(root, 'tools', 'check-cardputer.sh'),
    'fixture never executed',
  );
  await mkdir(join(root, 'firmware', 'cardputer-adv'), { recursive: true });
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  const unavailable = await planBuild(root, 'win32', 'interactive', () =>
    Promise.resolve(undefined),
  );
  expect(unavailable.kind).toBe('unavailable');
  if (unavailable.kind === 'unavailable')
    expect(unavailable.reason).toContain('No download');
  for (const profile of firmwareProfiles) {
    const plan = await planBuild(root, 'win32', profile, inspect);
    if (plan.kind !== 'ready' || !plan.result)
      throw new Error('Expected local plan');
    try {
      expect(plan.command).toBe('docker');
      expect(plan.args.slice(0, 10)).toEqual([
        '--host',
        'npipe:////./pipe/docker_engine',
        'run',
        '--rm',
        '--pull=never',
        '--network',
        'none',
        '--cpus',
        '2',
        '--memory',
      ]);
      expect(plan.args).toContain(id);
      expect(plan.args.at(-1)).toBe(profile);
      expect(plan.args.filter((a) => a.startsWith('type=bind'))).toEqual([
        'type=bind,source=' + plan.cwd + ',target=/src,readonly',
        'type=bind,source=' + plan.result + ',target=/studio-result',
      ]);
      for (const forbidden of [
        '--privileged',
        '--device',
        '--pid',
        '--ipc',
        '--net=host',
        '/var/run/docker.sock',
      ])
        expect(plan.args).not.toContain(forbidden);
    } finally {
      await cleanupResult(plan.result);
    }
  }
  expect(localDockerHost('linux')).toBe('unix:///var/run/docker.sock');
  expect(localDockerHost('darwin')).toBe('unix:///var/run/docker.sock');
  expect(localDockerHost('other')).toBeUndefined();
  expect(imageId('remote:foo')).toBeUndefined();
  expect(imageId(id + '\n')).toBe(id);
});
