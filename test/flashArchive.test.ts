import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import { LocalFlashArchive } from '../src/physical/flashArchive';
import { sha256 } from '../src/setup/artifact';
const board = {
  port: 'COM3',
  mac: '12:34:56:78:9a:bc',
  chip: 'esp32s3' as const,
  flashBytes: 8388608,
};
it('persists immutable complete backup and verifies size and hash on read', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bs-flash-test-'));
  try {
    const ar = new LocalFlashArchive(root);
    const bytes = Buffer.alloc(board.flashBytes, 0x55),
      backup = { board, bytes, sha256: sha256(bytes) };
    expect(await ar.load(board)).toBeUndefined();
    expect(await ar.save(backup)).toBe(true);
    expect(await ar.save(backup)).toBe(false);
    expect((await ar.load({ ...board, port: 'COM4' }))?.sha256).toBe(
      backup.sha256,
    );
    await writeFile(
      join(root, 'flash-v1', 'factory-123456789abc', 'factory.bin'),
      Buffer.alloc(board.flashBytes, 0x11),
    );
    await expect(ar.load(board)).rejects.toThrow();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
it('stores chronological fixed audit events using exclusive files without exposing raw serial', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bs-flash-test-'));
  try {
    const ar = new LocalFlashArchive(root);
    const journal = await ar.journal();
    await journal.record({ step: 'identity', result: 'passed', board });
    await journal.record({
      step: 'write',
      result: 'uncertain',
      board,
      commit: 'a'.repeat(40),
      sha256: 'b'.repeat(64),
    });
    await journal.close();
    expect(await ar.latest()).toMatchObject([
      { step: 'identity', result: 'passed' },
      { step: 'write', result: 'uncertain' },
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
