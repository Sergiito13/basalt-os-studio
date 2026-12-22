import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { markerLimit, readLocalMarker } from '../src/workspace/localMarkers';

let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'basalt-marker-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

it('reads an ordinary UTF-8 marker without altering it', async () => {
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  expect(await readLocalMarker(root, 'CMakeLists.txt')).toEqual({
    kind: 'text',
    text: 'project(BasaltOS)',
  });
});
it('reports missing fixed markers', async () => {
  expect(await readLocalMarker(root, 'CMakePresets.json')).toEqual({
    kind: 'missing',
  });
});
it('rejects directories', async () => {
  await mkdir(join(root, 'CMakeLists.txt'));
  expect(await readLocalMarker(root, 'CMakeLists.txt')).toEqual({
    kind: 'unavailable',
  });
});
it('rejects large markers before reading', async () => {
  await writeFile(join(root, 'CMakeLists.txt'), Buffer.alloc(markerLimit + 1));
  expect(await readLocalMarker(root, 'CMakeLists.txt')).toEqual({
    kind: 'unavailable',
  });
});
it('rejects invalid UTF-8', async () => {
  await writeFile(join(root, 'CMakePresets.json'), Buffer.from([255, 254]));
  expect(await readLocalMarker(root, 'CMakePresets.json')).toEqual({
    kind: 'unavailable',
  });
});
