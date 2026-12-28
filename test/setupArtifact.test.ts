import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { expect, it } from 'vitest';

import {
  artifactParts,
  inspectImage,
  readArtifact,
} from '../src/setup/artifact';

function image(hash = true): Buffer {
  const b = Buffer.alloc(48);
  b[0] = 0xe9;
  b[1] = 1;
  b.writeUInt16LE(9, 12);
  b[23] = Number(hash);
  b.writeUInt32LE(4, 28);
  b.set([1, 2, 3, 4], 32);
  b[47] = 0xef ^ 1 ^ 2 ^ 3 ^ 4;
  return hash ? Buffer.concat([b, createHash('sha256').update(b).digest()]) : b;
}

it('checks the ESP32-S3 segment bounds, checksum and embedded digest', () => {
  expect(inspectImage(image(false))).toBe('valid image checksum');
  expect(inspectImage(image())).toBe(
    'valid image checksum and embedded SHA-256',
  );
  const corrupt = image();
  corrupt[33] = 99;
  expect(inspectImage(corrupt)).toMatch(/invalid/);
  const digest = image();
  digest[70] = 0;
  expect(inspectImage(digest)).toMatch(/invalid/);
  expect(inspectImage(image().subarray(0, 30))).toMatch(/invalid/);
  const length = image();
  length.writeUInt32LE(0xffffffff, 28);
  expect(inspectImage(length)).toMatch(/invalid/);
  const chip = image();
  chip.writeUInt16LE(0, 12);
  expect(inspectImage(chip)).toMatch(/invalid/);
  expect(inspectImage(Buffer.alloc(10))).toMatch(/invalid/);
  expect(inspectImage(Buffer.concat([image(), Buffer.alloc(16)]))).toMatch(
    /unsupported/,
  );
});

it('reads only a bounded conventional artifact and returns explicit absence or corruption', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'bsst-artifact-')));
  try {
    expect(await readArtifact(root)).toEqual({ state: 'missing' });
    const path = join(root, ...artifactParts);
    await mkdir(dirname(path), { recursive: true });
    const bytes = image();
    await writeFile(path, bytes);
    expect(await readArtifact(root)).toEqual({
      state: 'observed',
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      integrity: 'valid image checksum and embedded SHA-256',
    });
    await writeFile(path, Buffer.from('not an image'));
    expect(await readArtifact(root)).toMatchObject({
      state: 'observed',
      integrity: 'invalid or unsupported ESP32-S3 image',
    });
    await writeFile(path, Buffer.alloc(0));
    expect(await readArtifact(root)).toEqual({ state: 'unavailable' });
    await writeFile(path, Buffer.alloc(8 * 1024 * 1024 + 1));
    expect(await readArtifact(root)).toEqual({ state: 'unavailable' });
    await rm(path);
    await mkdir(path);
    expect(await readArtifact(root)).toEqual({ state: 'unavailable' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('rejects a redirected artifact directory', async () => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), 'bsst-artifact-path-')),
  );
  try {
    const target = join(root, 'outside');
    await mkdir(target);
    const directory = dirname(join(root, ...artifactParts));
    await mkdir(dirname(directory), { recursive: true });
    await symlink(
      target,
      directory,
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    await writeFile(join(target, artifactParts[3]), image());
    expect(await readArtifact(root)).toEqual({ state: 'unavailable' });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
