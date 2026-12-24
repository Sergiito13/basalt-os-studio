import { expect, it } from 'vitest';

import {
  frameBytes,
  FrameReader,
  isKey,
  previewAction,
} from '../src/simulator/bridgeProtocol';
import { decodeDiagnostics } from '../src/simulator/diagnostics';

const packet = () =>
  Buffer.concat([
    Buffer.from([66, 83, 70, 49, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes, 17),
  ]);

it('decodes an exact fragmented frame and accepts the next frame', () => {
  const reader = new FrameReader(),
    data = packet();
  expect(reader.push(data.subarray(0, 3))).toBeUndefined();
  expect(reader.push(data.subarray(3, 500))).toBeUndefined();
  expect(reader.push(data.subarray(500))).toBe(
    data.subarray(8).toString('base64'),
  );
  expect(reader.push(data)).toHaveLength(86400);
});

it('rejects invalid headers and oversize output', () => {
  expect(() => new FrameReader().push(Buffer.alloc(frameBytes + 8))).toThrow(
    'Unsupported',
  );
  expect(() =>
    new FrameReader().push(Buffer.concat([packet(), Buffer.alloc(1)])),
  ).toThrow('Oversized');
});

it('validates message shapes and only accepts enumerated input', () => {
  for (const type of ['ready', 'start', 'stop', 'restart'])
    expect(previewAction({ type })).toEqual({ type });
  for (const code of [8, 9, 13, 27, 32, 126, 128, 134]) {
    expect(isKey(code)).toBe(true);
    expect(previewAction({ type: 'key', code })).toEqual({ type: 'key', code });
  }
  for (const appearance of ['adv', 'classic', 'zero', 'screen'])
    expect(previewAction({ type: 'appearance', appearance })).toEqual({
      type: 'appearance',
      appearance,
    });
  for (const value of [
    { type: 'appearance', appearance: '__proto__' },
    { type: 'appearance', appearance: 'zero', path: 'x' },
    { type: 'appearance', appearance: 5 },
    null,
    1,
    {},
    { type: 'start', command: 'x' },
    { type: 'key', code: 1 },
    { type: 'key', code: '13' },
    { type: 'key', code: 255 },
    { type: 'key', code: 32.5 },
    { type: 'key', code: 128, path: 'x' },
    { type: 'unknown' },
  ])
    expect(previewAction(value)).toBeUndefined();
});

it('decodes an exact BSF2 packet and isolates typed diagnostic records', () => {
  const snapshot = Buffer.alloc(168);
  snapshot[1] = 1;
  snapshot[2] = 1;
  snapshot[3] = 1;
  snapshot.writeUInt32LE(6, 4);
  snapshot[8] = 23;
  snapshot.writeUInt32LE(12, 9);
  const bytes = Buffer.concat([
    Buffer.from([66, 83, 70, 50, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes, 17),
    snapshot,
  ]);
  const reader = new FrameReader();
  expect(reader.push(bytes.subarray(0, 64808))).toBeUndefined();
  expect(reader.push(bytes.subarray(64808))).toHaveLength(86400);
  expect(reader.diagnostics).toEqual({
    bootStep: 0,
    faults: 1,
    degraded: 1,
    overwritten: 6,
    events: [{ code: 23, seconds: 12 }],
  });
  expect(() => reader.push(packet())).toThrow('Unsupported');
  snapshot[8] = 255;
  expect(() =>
    new FrameReader().push(Buffer.concat([bytes.subarray(0, 64808), snapshot])),
  ).toThrow('Invalid event');
  expect(previewAction({ type: 'diagnostic', code: 135 })).toEqual({
    type: 'diagnostic',
    code: 135,
  });
  expect(
    previewAction({ type: 'diagnostic', code: 135, path: 'x' }),
  ).toBeUndefined();
  expect(previewAction({ type: 'diagnostic', code: 141 })).toBeUndefined();
  expect(previewAction({ type: 'exportDiagnostics' })).toEqual({
    type: 'exportDiagnostics',
  });
});

it('rejects malformed or out-of-range diagnostics before publishing a snapshot', () => {
  for (const [offset, value] of [
    [0, 33],
    [1, 8],
    [2, 8],
    [3, 33],
  ] as const) {
    const snapshot = Buffer.alloc(168);
    snapshot[offset] = value;
    expect(() => decodeDiagnostics(snapshot)).toThrow('Invalid diagnostics');
  }
  expect(() => decodeDiagnostics(Buffer.alloc(167))).toThrow(
    'Invalid diagnostics',
  );
  expect(() => decodeDiagnostics(Buffer.alloc(169))).toThrow(
    'Invalid diagnostics',
  );
  expect(decodeDiagnostics(Buffer.alloc(168)).events).toEqual([]);
  expect(previewAction({ type: 'diagnostic', code: '135' })).toBeUndefined();
  expect(previewAction({ type: 'diagnostic', foo: 135 })).toBeUndefined();
  expect(() =>
    new FrameReader().push(Buffer.alloc(frameBytes + 8 + 169)),
  ).toThrow('Oversized');
});
