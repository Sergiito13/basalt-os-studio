import {
  chmod,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { planSimulator } from '../src/simulator/desktopSimulator';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'basalt-sim-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it('plans fixed configure and target-specific build without shell arguments', async () => {
  expect(await planSimulator(root, 'win32', 'configure')).toMatchObject({
    kind: 'ready',
    command: 'cmake',
    args: ['--preset', 'desktop-debug'],
  });
  const prefix = ['--build', '--preset', 'desktop-debug', '--target'];
  expect(await planSimulator(root, 'win32', 'buildBridge')).toMatchObject({
    command: 'cmake',
    args: [...prefix, 'basalt_studio_bridge'],
  });
  expect(await planSimulator(root, 'win32', 'build')).toMatchObject({
    command: 'cmake',
    args: [...prefix, 'basalt_preview'],
  });
  expect(await planSimulator(root, 'darwin', 'build')).toMatchObject({
    command: 'cmake',
    args: [...prefix, 'basalt_simulator'],
  });
});
it('reports unsupported or invalid roots and missing builds', async () => {
  expect(await planSimulator(root, 'other', 'launch')).toEqual({
    kind: 'unsupported',
  });
  expect(await planSimulator('relative', 'linux', 'launch')).toEqual({
    kind: 'unavailable',
  });
  expect(await planSimulator(root, 'win32', 'launch')).toEqual({
    kind: 'missing',
  });
  expect(
    await planSimulator(join(root, 'nonexistent'), 'win32', 'build'),
  ).toEqual({ kind: 'unavailable' });
});
it('resolves the actual fixed Windows preview path, never a similarly named file elsewhere', async () => {
  const dir = join(root, 'build', 'desktop-debug', 'simulator');
  await mkdir(dir, { recursive: true });
  await writeFile(join(root, 'basalt_preview.exe'), 'not the target');
  expect(await planSimulator(root, 'win32', 'launch')).toEqual({
    kind: 'missing',
  });
  const binary = join(dir, 'basalt_preview.exe');
  await writeFile(binary, 'synthetic file, never executed');
  expect(await planSimulator(root, 'win32', 'launch')).toMatchObject({
    kind: 'ready',
    args: [],
    label: 'Open Windows preview',
  });
});
it('rejects directories and junctions in the fixed output path', async () => {
  const dir = join(root, 'build', 'desktop-debug', 'simulator');
  await mkdir(dir, { recursive: true });
  await mkdir(join(dir, 'basalt_preview.exe'));
  expect(await planSimulator(root, 'win32', 'launch')).toEqual({
    kind: 'unavailable',
  });
  const link = join(root, 'alias');
  await symlink(dir, link, process.platform === 'win32' ? 'junction' : 'dir');
  expect(await planSimulator(link, 'win32', 'build')).toEqual({
    kind: 'unavailable',
  });
});
it('requires executable mode for the portable console target', async () => {
  const dir = join(root, 'build', 'desktop-debug', 'simulator');
  await mkdir(dir, { recursive: true });
  const binary = join(dir, 'basalt_simulator');
  await writeFile(binary, 'synthetic fixture');
  expect(await planSimulator(root, 'linux', 'launchBridge')).toEqual({
    kind: 'missing',
  });
  if (process.platform !== 'win32') {
    await chmod(binary, 0o644);
    expect(await planSimulator(root, 'linux', 'launch')).toEqual({
      kind: 'unavailable',
    });
  }
  await chmod(binary, 0o755);
  if (process.platform !== 'win32')
    expect(await planSimulator(root, 'linux', 'launch')).toMatchObject({
      kind: 'ready',
      label: 'Run console simulator',
    });
});
