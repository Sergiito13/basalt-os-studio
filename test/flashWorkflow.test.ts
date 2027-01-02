import { expect, it, vi } from 'vitest';

import type { RecoveryPackage } from '../src/build/recoveryPackage';
import {
  createFlashTarget,
  type FlashBackup,
  type FlashBoard,
  type FlashEvent,
  type FlashPort,
  type FlashTarget,
  runFlash,
} from '../src/physical/flashWorkflow';
import { sha256 } from '../src/setup/artifact';
const board: FlashBoard = {
  port: 'COM3',
  mac: '12:34:56:78:9a:bc',
  chip: 'esp32s3',
  flashBytes: 8388608,
};
const part = {
  bootloader: Buffer.alloc(64, 1),
  partition: Buffer.alloc(3072, 2),
  application: Buffer.alloc(1024, 3),
};
const pkg = {
  state: 'verified',
  parts: part,
  provenance: {
    profile: 'interactive',
    version: 'v1',
    time: 0,
    source: 'ci-declared',
    commit: 'a'.repeat(40),
  },
  manifest: {
    schema: 1,
    chip: 'esp32s3',
    flashBytes: 8388608,
    flashMode: 'dio',
    flashFreq: '80m',
    factoryCapacity: 2621440,
    files: [
      {
        name: 'bootloader.bin',
        address: 0,
        bytes: 64,
        sha256: sha256(part.bootloader),
      },
      {
        name: 'partition-table.bin',
        address: 32768,
        bytes: 3072,
        sha256: sha256(part.partition),
      },
      {
        name: 'application.bin',
        address: 65536,
        bytes: 1024,
        sha256: sha256(part.application),
      },
    ],
  },
} as unknown as RecoveryPackage;
function fixture() {
  const mem = Buffer.alloc(board.flashBytes, 0x52);
  let backup: FlashBackup | undefined;
  const port = {
    identify: vi.fn<FlashPort['identify']>(() => Promise.resolve({ ...board })),
    read: vi.fn<FlashPort['read']>((_b, address, count) =>
      Promise.resolve(Buffer.from(mem.subarray(address, address + count))),
    ),
    write: vi.fn<FlashPort['write']>((_b, segments) => {
      for (const s of segments) s.bytes.copy(mem, s.address);
      return Promise.resolve();
    }),
  };
  const store = {
    load: vi.fn(() => Promise.resolve(backup)),
    save: vi.fn((b: FlashBackup) => {
      backup = b;
      return Promise.resolve(true);
    }),
  };
  const record = vi.fn((event: FlashEvent) => {
    void event;
    return Promise.resolve();
  });
  const confirmBackup = vi.fn(() => Promise.resolve(true)),
    confirmWrite = vi.fn(() => Promise.resolve(true));
  return {
    mem,
    port,
    store,
    record,
    confirmBackup,
    confirmWrite,
    active: () => true,
  };
}
it('requires known exact layout and all recorded hashes', () => {
  const target = createFlashTarget(pkg);
  expect(target?.segments.map((s) => s.address)).toEqual([0, 32768, 65536]);
  const bad = structuredClone(pkg) as unknown as Extract<
    RecoveryPackage,
    { state: 'verified' }
  >;
  bad.manifest.files[0]!.address = 4096;
  expect(createFlashTarget(bad)).toBeUndefined();
  expect(createFlashTarget({ state: 'invalid' })).toBeUndefined();
});
it('backs up full flash twice before confirmation and verifies written bytes by readback', async () => {
  const f = fixture(),
    target = createFlashTarget(pkg)!;
  expect(await runFlash(f, target)).toBe('verified');
  expect(f.store.save).toHaveBeenCalledOnce();
  const bk = f.store.save.mock.calls[0]![0];
  expect(bk.bytes.length).toBe(8388608);
  expect(bk.sha256).toBe(sha256(Buffer.alloc(8388608, 0x52)));
  expect(f.port.read).toHaveBeenCalledTimes(5);
  expect(f.confirmWrite).toHaveBeenCalledOnce();
  expect(f.port.write).toHaveBeenCalledOnce();
  expect(f.mem[0x9000]).toBe(0x52);
  expect(f.record.mock.calls.flatMap((x) => x)).toContainEqual(
    expect.objectContaining({ step: 'readback', result: 'passed' }),
  );
});
it('blocks missing approval, corrupt target, failed backup and identity swap', async () => {
  const target = createFlashTarget(pkg)!;
  const cancelled = fixture();
  cancelled.confirmWrite.mockResolvedValue(false);
  expect(await runFlash(cancelled, target)).toBe('cancelled');
  expect(cancelled.port.write).not.toHaveBeenCalled();
  const corrupt = fixture();
  const t: FlashTarget = {
    ...target,
    segments: target.segments.map((x, i) =>
      i === 0 ? { ...x, sha256: 'f'.repeat(64) } : x,
    ),
  };
  expect(await runFlash(corrupt, t)).toBe('blocked');
  expect(corrupt.port.write).not.toHaveBeenCalled();
  const noBackup = fixture();
  noBackup.store.save.mockResolvedValue(false);
  expect(await runFlash(noBackup, target)).toBe('blocked');
  expect(noBackup.port.write).not.toHaveBeenCalled();
  const swap = fixture();
  swap.port.identify
    .mockResolvedValueOnce(board)
    .mockResolvedValue({ ...board, mac: '00:11:22:33:44:55' });
  expect(await runFlash(swap, target)).toBe('blocked');
  expect(swap.port.write).not.toHaveBeenCalled();
});
it('never reports a failed readback as installed, and restores original full backup only after fresh approval', async () => {
  const f = fixture();
  const target = createFlashTarget(pkg)!;
  f.port.write.mockResolvedValueOnce();
  expect(await runFlash(f, target)).toBe('uncertain');
  expect(await runFlash(f, 'factory')).toBe('verified');
  expect(f.confirmWrite).toHaveBeenCalledTimes(2);
  expect(f.mem.equals(Buffer.alloc(8388608, 0x52))).toBe(true);
});

it('backup-only and rejected factory-state confirmation issue no write commands', async () => {
  const f = fixture();
  expect(await runFlash(f, 'backup')).toBe('verified');
  expect(f.port.write).not.toHaveBeenCalled();
  expect(f.confirmWrite).not.toHaveBeenCalled();
  const denied = fixture();
  denied.confirmBackup.mockResolvedValue(false);
  expect(await runFlash(denied, createFlashTarget(pkg)!)).toBe('cancelled');
  expect(denied.port.read).not.toHaveBeenCalled();
  expect(denied.port.write).not.toHaveBeenCalled();
});
it('does not accept divergent factory reads or unrecordable write approval', async () => {
  const f = fixture();
  f.port.read
    .mockResolvedValueOnce(Buffer.alloc(8388608, 1))
    .mockResolvedValueOnce(Buffer.alloc(8388608, 2));
  expect(await runFlash(f, createFlashTarget(pkg)!)).toBe('blocked');
  expect(f.store.save).not.toHaveBeenCalled();
  const noJournal = fixture();
  noJournal.record.mockRejectedValueOnce(new Error('disk error'));
  expect(await runFlash(noJournal, createFlashTarget(pkg)!)).toBe('blocked');
  expect(noJournal.port.write).not.toHaveBeenCalled();
});
