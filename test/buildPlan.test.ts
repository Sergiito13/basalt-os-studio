import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { imageId, localDockerHost, planBuild } from '../src/build/buildPlan';
import { cleanupResult } from '../src/build/buildResults';
import { firmwareProfiles } from '../src/core/buildTypes';
import {
  fixtureDocker,
  fixtureId,
  metadata,
  ref557,
  sdkFixture,
} from './support/sdk';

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
  const id = fixtureId,
    inspect = vi.fn((_host: string, ref: string) =>
      Promise.resolve(metadata(ref)),
    );
  const noWorkflow = await planBuild(
    root,
    'win32',
    'interactive',
    inspect,
    fixtureDocker,
  );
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
  await sdkFixture(root);
  const unavailable = await planBuild(
    root,
    'win32',
    'interactive',
    () => Promise.resolve(undefined),
    fixtureDocker,
  );
  expect(unavailable.kind).toBe('unavailable');
  if (unavailable.kind === 'unavailable')
    expect(unavailable.reason).toContain('No download');
  for (const profile of firmwareProfiles) {
    const plan = await planBuild(
      root,
      'win32',
      profile,
      inspect,
      fixtureDocker,
    );
    if (plan.kind !== 'ready' || !plan.result)
      throw new Error('Expected local plan');
    try {
      expect(plan.command).toBe('docker');
      expect(plan.args.slice(0, 12)).toEqual([
        '--host',
        'npipe:////./pipe/docker_engine',
        'run',
        '--rm',
        '--pull=never',
        '--platform',
        'linux/amd64',
        '--network',
        'none',
        '--cpus',
        '2',
        '--memory',
      ]);
      expect(plan.args).toContain(id);
      expect(inspect).toHaveBeenCalledWith(
        localDockerHost('win32'),
        ref557,
        'docker',
      );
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

it('executes the fixed capture with a local synthetic runner, preserving exit and bounded rows', async () => {
  await mkdir(join(root, 'tools'));
  await mkdir(join(root, 'firmware', 'cardputer-adv'), { recursive: true });
  await mkdir(join(root, 'result'));
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  await writeFile(
    join(root, 'tools', 'check-cardputer.sh'),
    "printf '%s\n' 'Factory app: 101 / 100 bytes, free -1 bytes (-1.00%); minimum 10 bytes' 'Memory Type Usage Summary' '| Memory Type/Section | Used [bytes] | Used [%] | Remain [bytes] | Total [bytes] |' '│ DIRAM │ 25 │ 25 │ 75 │ 100 │' '│ .text │ 25 │ 25 │ │ │' 'Total image size: 101 bytes' 'Other log line'; exit 7\n",
  );
  await sdkFixture(root);
  const plan = await planBuild(
    root,
    process.platform,
    'interactive',
    (_host, ref) => Promise.resolve(metadata(ref)),
    fixtureDocker,
  );
  if (plan.kind !== 'ready' || !plan.result) throw new Error('Expected plan');
  try {
    const script = plan.args.at(-3);
    if (!script) throw new Error('Expected fixed script');
    const bash =
      process.platform === 'win32'
        ? join(
            process.env.ProgramFiles ?? 'C:\\Program Files',
            'Git',
            'bin',
            'bash.exe',
          )
        : '/bin/bash';
    const result = spawnSync(
      bash,
      [
        '-c',
        script.replaceAll('/studio-result', './result'),
        'studio-build',
        'interactive',
      ],
      { cwd: root, encoding: 'utf8', timeout: 5000, windowsHide: true },
    );
    expect(result.error).toBeUndefined();
    expect(result.status).toBe(7);
    expect(result.stdout).toContain('Other log line');
    expect(
      (await readFile(join(root, 'result', 'metrics.txt'), 'utf8')).trim(),
    ).toBe(
      'Factory app: 101 / 100 bytes, free -1 bytes (-1.00%); minimum 10 bytes',
    );
    expect(
      (await readFile(join(root, 'result', 'diram.txt'), 'utf8')).trim(),
    ).toBe('│ DIRAM │ 25 │ 25 │ 75 │ 100 │');
    expect(
      (
        await readFile(join(root, 'result', 'memory-sections.txt'), 'utf8')
      ).trim(),
    ).toBe('│ DIRAM │ 25 │ 25 │ 75 │ 100 │\n│ .text │ 25 │ 25 │ │ │');
  } finally {
    await cleanupResult(plan.result);
  }
});

it('copies only fixed recovery artifacts from the fresh successful disposable result, preserving original bytes and exit', async () => {
  await mkdir(join(root, 'tools'));
  await mkdir(join(root, 'firmware', 'cardputer-adv'), { recursive: true });
  await mkdir(join(root, 'result'));
  await mkdir(join(root, 'basalt-adv.12345678', 'build'), { recursive: true });
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  const app = join(
    root,
    'basalt-adv.12345678',
    'build',
    'basalt_cardputer_adv.bin',
  );
  const payload = Buffer.from([1, 2, 3, 4]);
  await writeFile(app, payload);
  const build = join(root, 'basalt-adv.12345678', 'build');
  await mkdir(join(build, 'bootloader'));
  await mkdir(join(build, 'partition_table'));
  await writeFile(join(build, 'bootloader', 'bootloader.bin'), payload);
  await writeFile(
    join(build, 'partition_table', 'partition-table.bin'),
    payload,
  );
  await writeFile(join(build, 'flasher_args.json'), '{}');
  await writeFile(join(build, 'private.txt'), 'must not copy');
  await writeFile(
    join(root, 'basalt-adv.12345678', 'sdkconfig'),
    [
      'CONFIG_IDF_TARGET="esp32s3"',
      '# CONFIG_BASALT_SD_SMOKE is not set',
      'CONFIG_PARTITION_TABLE_OFFSET=0x8000',
      'CONFIG_PRIVATE_KEY="not for capture"',
      'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="not for capture"',
    ].join('\n'),
  );
  await writeFile(join(root, 'tools', 'check-cardputer.sh'), 'exit 0\n');
  await sdkFixture(root);
  const plan = await planBuild(
    root,
    process.platform,
    'interactive',
    (_host, ref) => Promise.resolve(metadata(ref)),
    fixtureDocker,
  );
  if (plan.kind !== 'ready' || !plan.result) throw new Error('Expected plan');
  try {
    const script = plan.args.at(-3);
    if (!script) throw new Error('Expected fixed script');
    const bash =
      process.platform === 'win32'
        ? join(
            process.env.ProgramFiles ?? 'C:\Program Files',
            'Git',
            'bin',
            'bash.exe',
          )
        : '/bin/bash';
    const run = spawnSync(
      bash,
      [
        '-c',
        script
          .replaceAll('/studio-result', './result')
          .replaceAll('/tmp/basalt-adv.', './basalt-adv.'),
        'studio-build',
        'interactive',
      ],
      {
        cwd: root,
        encoding: 'utf8',
        timeout: 5000,
        windowsHide: true,
      },
    );
    expect(run.error).toBeUndefined();
    expect(run.status).toBe(0);
    expect(await readFile(join(root, 'result', 'application.bin'))).toEqual(
      payload,
    );
    expect(await readFile(app)).toEqual(payload);
    expect(
      (
        await readFile(join(root, 'result', 'config-evidence.txt'), 'utf8')
      ).trim(),
    ).toBe(
      'CONFIG_IDF_TARGET="esp32s3"\n# CONFIG_BASALT_SD_SMOKE is not set\nCONFIG_PARTITION_TABLE_OFFSET=0x8000',
    );
    expect(await readFile(join(root, 'result', 'bootloader.bin'))).toEqual(
      payload,
    );
    expect(await readFile(join(root, 'result', 'partition-table.bin'))).toEqual(
      payload,
    );
    expect(
      await readFile(join(root, 'result', 'flasher_args.json'), 'utf8'),
    ).toBe('{}');
    await expect(
      readFile(join(root, 'result', 'private.txt')),
    ).rejects.toThrow();
  } finally {
    await cleanupResult(plan.result);
  }
});

it('fails closed without a reviewed SDK declaration, before querying any local image', async () => {
  await mkdir(join(root, 'tools'));
  await writeFile(join(root, 'tools', 'check-cardputer.sh'), 'inert fixture');
  await mkdir(join(root, 'firmware', 'cardputer-adv'), { recursive: true });
  await writeFile(
    join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
    'fixture',
  );
  const inspect = vi.fn(() => Promise.resolve('sha256:' + 'a'.repeat(64)));
  const plan = await planBuild(
    root,
    'win32',
    'interactive',
    inspect,
    fixtureDocker,
  );
  if (plan.kind === 'ready' && plan.result) await cleanupResult(plan.result);
  expect(plan.kind).toBe('unavailable');
  expect(inspect).not.toHaveBeenCalled();
});
