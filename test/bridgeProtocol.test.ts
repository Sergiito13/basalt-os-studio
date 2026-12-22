import { expect, it } from 'vitest';

import {
  frameBytes,
  FrameReader,
  isKey,
  previewAction,
} from '../src/simulator/bridgeProtocol';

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
  expect(() => new FrameReader().push(Buffer.alloc(frameBytes + 9))).toThrow(
    'Oversized',
  );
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
