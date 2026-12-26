import { expect, it } from 'vitest';

import {
  frameBytes,
  FrameReader,
  previewAction,
} from '../src/simulator/bridgeProtocol';
import {
  decodeEnergy,
  energyCommands,
  type EnergySnapshot,
  EnergyTimeline,
} from '../src/simulator/energy';

function metadata(): Buffer {
  const data = Buffer.alloc(40);
  data.set([1, 20, 15, 1]);
  data.writeUInt32LE(30000, 4);
  data.writeUInt32LE(500, 8);
  data.writeUInt32LE(2, 20);
  data.writeUInt32LE(0, 24);
  data.writeUInt32LE(0xffffffff, 28);
  data.writeUInt32LE(30500, 32);
  data.writeUInt32LE(89500, 36);
  return data;
}
const packet = (energy = metadata()) =>
  Buffer.concat([
    Buffer.from([66, 83, 70, 52, 240, 0, 135, 0]),
    Buffer.alloc(frameBytes),
    Buffer.alloc(168),
    energy,
  ]);

it('decodes genuine-shaped BSF4 metadata, fragments and zero measured latency distinct from N/D', () => {
  const frame = packet();
  const reader = new FrameReader();
  expect(reader.push(frame.subarray(0, frame.length - 1))).toBeUndefined();
  expect(reader.push(frame.subarray(frame.length - 1))).toHaveLength(86400);
  expect(reader.diagnostics?.energy).toEqual({
    state: 1,
    brightness: 20,
    battery: 15,
    low: true,
    transfers: false,
    checkpointFailed: false,
    dwellMs: [30000, 500, 0, 0],
    wakes: 2,
    lastWakeMs: 0,
    firstKeyMs: null,
    elapsedMs: 30500,
    deadlineMs: 89500,
  });
  expect(() =>
    reader.push(Buffer.from([66, 83, 70, 51, 240, 0, 135, 0])),
  ).toThrow('Unsupported');
  const missing = metadata();
  missing[0] = 3;
  missing[1] = 0;
  missing[2] = 255;
  missing[3] = 1;
  missing.writeUInt32LE(0xffffffff, 36);
  expect(decodeEnergy(missing)).toMatchObject({
    battery: null,
    low: true,
    deadlineMs: null,
  });
  const active = metadata();
  active[0] = 0;
  active[3] = 6;
  expect(decodeEnergy(active)).toMatchObject({
    transfers: true,
    checkpointFailed: true,
  });
});

it('rejects malformed, oversized and contradictory energy frames', () => {
  for (const [offset, value] of [
    [0, 4],
    [1, 101],
    [2, 101],
    [3, 8],
    [1, 0],
    [0, 3],
    [3, 2],
  ] as const) {
    const data = metadata();
    data[offset] = value;
    expect(() => decodeEnergy(data)).toThrow('Invalid energy');
    expect(() => new FrameReader().push(packet(data))).toThrow(
      'Invalid energy',
    );
  }
  for (const length of [39, 41])
    expect(() => decodeEnergy(Buffer.alloc(length))).toThrow('Invalid energy');
  expect(() =>
    new FrameReader().push(Buffer.concat([packet(), Buffer.alloc(1)])),
  ).toThrow('Oversized');
});

it('only accepts explicit energy commands with an exact schema', () => {
  expect(previewAction({ type: 'startEnergy' })).toEqual({
    type: 'startEnergy',
  });
  for (const code of energyCommands)
    expect(previewAction({ type: 'energy', code })).toEqual({
      type: 'energy',
      code,
    });
  for (const value of [
    { type: 'energy', code: '141' },
    { type: 'energy', code: 140 },
    { type: 'energy', code: 148 },
    { type: 'energy', code: 141, command: 'x' },
    { type: 'startEnergy', path: 'x' },
    { type: 'key', code: 141 },
    { type: 'diagnostic', code: 141 },
  ])
    expect(previewAction(value)).toBeUndefined();
});

it('records only changes from snapshots, retains the latest 32 entries and resets', () => {
  const timeline = new EnergyTimeline();
  const snapshot = decodeEnergy(metadata());
  timeline.observe(snapshot);
  timeline.observe({ ...snapshot, elapsedMs: 40000, wakes: 3 });
  expect(timeline.events).toHaveLength(1);
  for (let i = 0; i < 40; i++) {
    const next: EnergySnapshot = {
      ...snapshot,
      state: i % 2,
      elapsedMs: 41000 + i,
      brightness: i % 2 ? 20 : 100,
    };
    timeline.observe(next);
  }
  expect(timeline.events).toHaveLength(32);
  expect(timeline.events.at(-1)).toMatchObject({ elapsedMs: 41039, state: 1 });
  timeline.observe({ ...snapshot, battery: null, elapsedMs: 42000 });
  timeline.observe({
    ...snapshot,
    battery: null,
    low: false,
    elapsedMs: 43000,
  });
  expect(timeline.events.at(-1)).toMatchObject({
    elapsedMs: 43000,
    low: false,
  });
  timeline.reset();
  expect(timeline.events).toEqual([]);
});
