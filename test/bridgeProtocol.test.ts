import { expect, it } from 'vitest';

import {
  frameBytes,
  FrameReader,
  isKey,
  previewAction,
} from '../src/simulator/bridgeProtocol';
import { decodeDiagnostics, eventNames } from '../src/simulator/diagnostics';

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
  for (const type of [
    'ready',
    'start',
    'stop',
    'restart',
    'startRecoveryInterrupted',
    'startRecoveryCorrupt',
    'startRecoveryStable',
    'startCapabilities',
    'startStandby',
    'cancelStandby',
    'startStorageFile',
    'cancelStorageFile',
    'visualBaseline',
    'visualCurrent',
    'visualClear',
    'replayVertical',
    'replayHorizontal',
    'cancelReplay',
  ])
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
    { type: 'replayVertical', code: 13 },
    { type: 'replayHorizontal', keys: [13] },
    { type: 'cancelReplay', path: 'x' },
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
    new FrameReader().push(Buffer.alloc(frameBytes + 8 + 168 + 41)),
  ).toThrow('Oversized');
});

it('accepts explicit BSF3 hardware state and rejects out-of-range fields', () => {
  const header = Buffer.from([66, 83, 70, 51, 240, 0, 135, 0]);
  const frame = Buffer.alloc(frameBytes);
  const diagnostic = Buffer.alloc(168);
  const hardware = Buffer.from([7, 1, 0, 15, 1]);
  const reader = new FrameReader();
  const packet = Buffer.concat([header, frame, diagnostic, hardware]);
  expect(reader.push(packet.subarray(0, packet.length - 2))).toBeUndefined();
  expect(reader.push(packet.subarray(packet.length - 2))).toHaveLength(86400);
  expect(reader.diagnostics?.hardware).toEqual({
    step: 7,
    pixels: 1,
    keyboard: 0,
    keys: 15,
    ready: true,
  });
  for (const [index, value] of [
    [0, 9],
    [1, 4],
    [2, 4],
    [3, 16],
    [4, 2],
  ] as const) {
    const invalid = Buffer.from(hardware);
    invalid[index] = value;
    expect(() =>
      new FrameReader().push(
        Buffer.concat([header, frame, diagnostic, invalid]),
      ),
    ).toThrow('Invalid diagnostics');
  }
  expect(previewAction({ type: 'startHardware' })).toEqual({
    type: 'startHardware',
  });
  expect(
    previewAction({ type: 'startHardware', command: 'x' }),
  ).toBeUndefined();
});

it('retains the BSF2 event vocabulary but exposes the four real supervisor events through BSF3', () => {
  const diagnostic = Buffer.alloc(168);
  diagnostic[3] = 4;
  for (let i = 0; i < 4; i++) {
    diagnostic[8 + i * 5] = 31 + i;
    diagnostic.writeUInt32LE(i, 9 + i * 5);
  }
  const old = Buffer.concat([
    Buffer.from([66, 83, 70, 50, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes),
    diagnostic,
  ]);
  const modern = Buffer.concat([
    Buffer.from([66, 83, 70, 51, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes),
    diagnostic,
    Buffer.alloc(5),
  ]);
  expect(() => new FrameReader().push(old)).toThrow('Invalid event');
  const reader = new FrameReader();
  expect(reader.push(modern)).toHaveLength(86400);
  expect(reader.diagnostics?.events).toEqual(
    [31, 32, 33, 34].map((code, seconds) => ({ code, seconds })),
  );
  diagnostic[8] = 39;
  expect(() =>
    new FrameReader().push(
      Buffer.concat([modern.subarray(0, 64808), diagnostic, Buffer.alloc(5)]),
    ),
  ).toThrow('Invalid event');
});

it('decodes native BSF6 states and rejects invalid or mixed protocol frames', () => {
  const prefix = Buffer.concat([
    Buffer.from([66, 83, 70, 54, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes + 168),
  ]);
  const states = Buffer.from([3, 5, 4, 0, 6, 6, 6]);
  const reader = new FrameReader();
  expect(reader.push(prefix)).toBeUndefined();
  expect(reader.push(states)).toHaveLength(86400);
  expect(reader.diagnostics?.capabilities).toEqual([...states]);
  expect(() => reader.push(packet())).toThrow('Unsupported');
  expect(() =>
    new FrameReader().push(
      Buffer.concat([prefix, Buffer.from([3, 5, 4, 7, 6, 6, 6])]),
    ),
  ).toThrow('Invalid');
  expect(() =>
    new FrameReader().push(Buffer.concat([prefix, states, Buffer.alloc(1)])),
  ).toThrow('Oversized');
});

it('accepts a fragmented BSF7 trailer and rejects oversized and mixed data', () => {
  const prefix = Buffer.concat([
    Buffer.from([66, 83, 70, 55, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes + 168),
  ]);
  const trailer = Buffer.alloc(12);
  const reader = new FrameReader();
  expect(reader.push(prefix)).toBeUndefined();
  expect(reader.push(trailer)).toHaveLength(86400);
  expect(reader.diagnostics?.performance).toEqual({
    renderUs: 0,
    dispatchUs: 0,
    peakKiB: 0,
  });
  expect(() => reader.push(packet())).toThrow('Unsupported');
  expect(() =>
    new FrameReader().push(Buffer.concat([prefix, trailer, Buffer.alloc(1)])),
  ).toThrow('Oversized');
  expect(previewAction({ type: 'startPerformance' })).toEqual({
    type: 'startPerformance',
  });
  expect(previewAction({ type: 'startPerformance', code: 1 })).toBeUndefined();
});

it('accepts only canonical bounded custom replay messages', () => {
  expect(
    previewAction({ type: 'runReplay', steps: [131, 129, 128, 130] }),
  ).toEqual({ type: 'runReplay', steps: [131, 129, 128, 130] });
  expect(previewAction({ type: 'saveReplay', steps: [128] })).toEqual({
    type: 'saveReplay',
    steps: [128],
  });
  expect(previewAction({ type: 'loadReplay' })).toEqual({ type: 'loadReplay' });
  for (const type of ['runReplay', 'saveReplay']) {
    for (const steps of [
      [],
      [13],
      [27],
      [49],
      [132],
      ['128'],
      [130.2],
      Array(25).fill(128),
      Array(2),
      '128',
    ]) {
      expect(previewAction({ type, steps })).toBeUndefined();
    }
    expect(
      previewAction({ type, steps: [128], path: 'anything' }),
    ).toBeUndefined();
  }
});

it('accepts only validated bounded suite routes and explicit cancellation', () => {
  const routes = [
    { kind: 'vertical' },
    { kind: 'draft', steps: [128, 131] },
    { kind: 'saved', steps: [129] },
  ];
  expect(previewAction({ type: 'runSuite', routes })).toEqual({
    type: 'runSuite',
    routes,
  });
  expect(previewAction({ type: 'runSuite', routes, compare: true })).toEqual({
    type: 'runSuite',
    routes,
    compare: true,
  });
  expect(previewAction({ type: 'cancelSuite' })).toEqual({
    type: 'cancelSuite',
  });
  for (const value of [
    { type: 'runSuite', routes: [] },
    { type: 'runSuite', routes: [{ kind: 'draft', steps: [13] }] },
    { type: 'runSuite', routes: [{ kind: 'horizontal', steps: [128] }] },
    { type: 'runSuite', routes, path: 'forbidden' },
    { type: 'runSuite', routes, compare: 'yes' },
    { type: 'runSuite', routes, compare: false },
    { type: 'cancelSuite', code: 13 },
  ])
    expect(previewAction(value)).toBeUndefined();
});

it('accepts verified native saver and session event codes only for the extended vocabulary, including critical BSF4', () => {
  const diagnostic = Buffer.alloc(168);
  diagnostic[3] = 4;
  for (let i = 0; i < 4; i++) {
    diagnostic[8 + 5 * i] = 35 + i;
    diagnostic.writeUInt32LE(i, 9 + 5 * i);
  }
  expect(() => decodeDiagnostics(diagnostic)).toThrow('Invalid event');
  expect(decodeDiagnostics(diagnostic, true).events).toEqual(
    [35, 36, 37, 38].map((code, seconds) => ({ code, seconds })),
  );
  expect(eventNames.slice(35)).toEqual([
    'Battery saver enabled',
    'Battery saver disabled',
    'Settings saved',
    'Sessions busy',
  ]);
  const energy = Buffer.alloc(40);
  energy.set([3, 0, 5, 1]);
  const header = Buffer.from([66, 83, 70, 52, 240, 0, 135, 0]);
  const reader = new FrameReader();
  expect(
    reader.push(
      Buffer.concat([header, Buffer.alloc(frameBytes), diagnostic, energy]),
    ),
  ).toHaveLength(86400);
  expect(reader.diagnostics?.energy).toMatchObject({
    state: 3,
    battery: 5,
    brightness: 0,
    low: true,
  });
  for (const code of [39, 255]) {
    diagnostic[8] = code;
    expect(() => decodeDiagnostics(diagnostic, true)).toThrow('Invalid event');
    expect(() =>
      new FrameReader().push(
        Buffer.concat([header, Buffer.alloc(frameBytes), diagnostic, energy]),
      ),
    ).toThrow('Invalid event');
  }
});
