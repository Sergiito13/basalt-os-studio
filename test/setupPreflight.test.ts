import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { localDockerHost } from '../src/build/buildPlan';
import { preflight } from '../src/setup/preflight';
import { findTool, inspectTools } from '../src/setup/toolInventory';
import { metadata, ref557, sdkFixture } from './support/sdk';

it('reports missing tools without contacting any Docker endpoint', async () => {
  const inspect = vi.fn();
  const result = await inspectTools(process.platform, '', tmpdir(), inspect);
  expect(result.map((r) => r.state)).toEqual([
    'missing',
    'missing',
    'missing',
    'missing',
    'missing',
  ]);
  expect(inspect).not.toHaveBeenCalled();
  expect(
    (await inspectTools('unsupported', '', tmpdir(), inspect)).at(-1)?.state,
  ).toBe('unsupported');
});

it('uses only outside-workspace absolute tool candidates and local cached-image inspection', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'bsst-tools-')));
  const project = join(root, 'project');
  const bin = join(root, 'bin');
  const executable = (name: string) =>
    name + (process.platform === 'win32' ? '.exe' : '');
  const inspect = vi.fn((_host: string, ref: string) =>
    Promise.resolve(metadata(ref)),
  );
  try {
    await mkdir(project);
    await sdkFixture(project);
    await mkdir(bin);
    for (const name of ['cmake', 'ninja', 'g++', 'docker'])
      await writeFile(join(bin, executable(name)), 'inert fixture', {
        mode: 0o700,
      });
    await writeFile(join(project, executable('docker')), 'workspace fixture', {
      mode: 0o700,
    });
    const path = ['relative', project, bin].join(delimiter);
    expect(
      await findTool('docker', process.platform, project, project),
    ).toBeUndefined();
    const tools = await inspectTools(process.platform, path, project, inspect);
    expect(tools.map((r) => r.state)).toEqual(Array(5).fill('present'));
    expect(inspect).toHaveBeenCalledWith(
      localDockerHost(process.platform),
      ref557,
      join(bin, executable('docker')),
    );
    expect(tools.at(-1)?.detail).toContain('Declared ESP-IDF 5.5.7');
    expect(tools.at(-1)?.detail).toContain(
      'SDK version actually compiled: N/D',
    );
    inspect.mockResolvedValue({ ...metadata(ref557), id: 'not an image id' });
    expect(
      (await inspectTools(process.platform, path, project, inspect)).at(-1)
        ?.state,
    ).toBe('unavailable');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('reports workflow and artifact availability without running a build', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'bsst-preflight-')));
  try {
    expect(
      await preflight(
        root,
        'fixture',
        'smoke',
        process.platform,
        '',
        undefined,
        'Disconnected',
      ),
    ).toMatchObject({
      workflow: false,
      artifact: { state: 'missing' },
      profile: 'smoke',
    });
    await mkdir(join(root, 'tools'));
    await mkdir(join(root, 'firmware', 'cardputer-adv'), { recursive: true });
    await writeFile(join(root, 'tools', 'check-cardputer.sh'), 'inert fixture');
    await writeFile(
      join(root, 'firmware', 'cardputer-adv', 'CMakeLists.txt'),
      'inert fixture',
    );
    expect(
      await preflight(
        root,
        'fixture',
        'diagnostics',
        process.platform,
        '',
        undefined,
        'Disconnected',
      ),
    ).toMatchObject({
      workflow: true,
      artifact: { state: 'missing' },
      profile: 'diagnostics',
    });
    expect(
      await preflight(
        root,
        'fixture',
        'interactive',
        'unsupported',
        '',
        undefined,
        'Disconnected',
      ),
    ).toBeUndefined();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
