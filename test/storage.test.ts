import { expect, it } from 'vitest';

import {
  frameBytes,
  FrameReader,
  previewAction,
} from '../src/simulator/bridgeProtocol';
import { decodeStorage, storageCommands } from '../src/simulator/storage';

const gib = 1024n ** 3n;
function metadata() {
  const data = Buffer.alloc(20);
  data.set([1, 0xd1, 1, 0]);
  data.writeBigUInt64LE(64n * gib, 4);
  data.writeBigUInt64LE(64n * gib - 123n, 12);
  return data;
}
const packet = (storage = metadata()) =>
  Buffer.concat([
    Buffer.from([66, 83, 70, 53, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes),
    Buffer.alloc(168),
    storage,
  ]);

it('decodes 64-bit observed space and fragmented BSF5 frames, retaining zero distinct from N/D', () => {
  const reader = new FrameReader();
  const data = packet();
  expect(reader.push(data.subarray(0, data.length - 1))).toBeUndefined();
  expect(reader.push(data.subarray(data.length - 1))).toHaveLength(86400);
  expect(reader.diagnostics?.storage).toEqual({
    state: 1,
    managerState: 1,
    result: 0,
    present: true,
    readFault: false,
    metadataFault: false,
    cleanupFault: false,
    active: true,
    confirming: false,
    allowed: true,
    total: Number(64n * gib),
    free: Number(64n * gib - 123n),
  });
  const zero = metadata();
  zero.writeBigUInt64LE(0n, 12);
  expect(decodeStorage(zero).free).toBe(0);
  const inactive = Buffer.alloc(20);
  inactive.set([1, 1]);
  expect(decodeStorage(inactive)).toMatchObject({
    active: false,
    total: null,
    free: null,
  });
  const pending = Buffer.alloc(20);
  pending.set([4, 0x59, 4, 8]);
  expect(decodeStorage(pending)).toMatchObject({
    state: 4,
    cleanupFault: true,
    total: null,
    free: null,
    result: 8,
  });
  expect(() =>
    reader.push(Buffer.from([66, 83, 70, 52, 240, 0, 135, 0])),
  ).toThrow('Unsupported');
});
it('rejects invalid storage state, stale measurements, mismatched manager, and unsafe numeric ranges', () => {
  for (const [offset, value] of [
    [0, 5],
    [0, 2],
    [1, 0xd0],
    [1, 1],
    [1, 0xd5],
    [2, 4],
    [3, 15],
  ] as const) {
    const data = metadata();
    data[offset] = value;
    expect(() => decodeStorage(data)).toThrow('Invalid storage');
  }
  for (const value of [0n, 65n * gib, 1n]) {
    const data = metadata();
    data.writeBigUInt64LE(value, 4);
    expect(() => new FrameReader().push(packet(data))).toThrow(
      'Invalid storage',
    );
  }
  for (const length of [19, 21])
    expect(() => decodeStorage(Buffer.alloc(length))).toThrow(
      'Invalid storage',
    );
  expect(() =>
    new FrameReader().push(Buffer.concat([packet(), Buffer.alloc(1)])),
  ).toThrow('Oversized');
});
it('only accepts explicit storage commands and exact preview schema', () => {
  expect(previewAction({ type: 'startStorage' })).toEqual({
    type: 'startStorage',
  });
  for (const code of storageCommands)
    expect(previewAction({ type: 'storage', code })).toEqual({
      type: 'storage',
      code,
    });
  for (const value of [
    { type: 'storage', code: '148' },
    { type: 'storage', code: 147 },
    { type: 'storage', code: 159 },
    { type: 'storage', code: 148, path: 'host' },
    { type: 'startStorage', path: 'host' },
    { type: 'key', code: 148 },
    { type: 'diagnostic', code: 148 },
    { type: 'energy', code: 148 },
  ])
    expect(previewAction(value)).toBeUndefined();
});
