import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, vi } from 'vitest';

import { EsptoolTransport } from '../src/physical/esptoolTransport';
import { sha256 } from '../src/setup/artifact';
const board = {
  port: 'COM3',
  mac: '12:34:56:78:9a:bc',
  chip: 'esp32s3' as const,
  flashBytes: 8388608,
};
it('stages and verifies bytes before fixed commands, only explicit port, rejects identity substitution', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bs-adapter-'));
  try {
    const run = vi.fn(async (args: readonly string[], cwd: string) => {
      if (args.includes('get-security-info'))
        return 'Chip ID: 9\nFlags: 0x00000000 (0b0)\nSecure Boot: Disabled\nFlash Encryption: Disabled\n';
      if (args.includes('flash-id'))
        return 'Detected flash size: 8MB\nMAC: 12:34:56:78:9a:bc\n';
      if (args.includes('read-flash'))
        await writeFile(join(cwd, 'read.bin'), Buffer.alloc(64, 2), {
          flag: 'wx',
        });
      if (args.includes('write-flash'))
        expect(await readFile(join(cwd, 'application.bin'))).toEqual(
          Buffer.alloc(64, 3),
        );
      return '';
    });
    const t = new EsptoolTransport('COM3', root, run);
    const detected = await t.identify();
    expect(detected).toEqual(board);
    expect(await t.read(board, 0, 64)).toEqual(Buffer.alloc(64, 2));
    const b = Buffer.alloc(64, 3),
      s = { address: 0, bytes: b, sha256: sha256(b) };
    const segments = [s, { ...s, address: 32768 }, { ...s, address: 65536 }];
    await expect(
      t.write({ ...board, mac: '00:11:22:33:44:55' }, segments),
    ).rejects.toThrow();
    expect(run.mock.calls.some((c) => c[0].includes('write-flash'))).toBe(
      false,
    );
    await expect(
      t.write(board, [{ ...s, sha256: 'f'.repeat(64) }, ...segments.slice(1)]),
    ).rejects.toThrow();
    const oversize = Buffer.alloc(0x8001);
    await expect(
      t.write(board, [
        { ...s, bytes: oversize, sha256: sha256(oversize) },
        ...segments.slice(1),
      ]),
    ).rejects.toThrow();
    await t.write(board, segments);
    expect(
      run.mock.calls.filter((c) => c[0].includes('write-flash')),
    ).toHaveLength(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
