import { expect, it } from 'vitest';

import type { DiagnosticSnapshot } from '../src/simulator/diagnostics';
import type { StorageSnapshot } from '../src/simulator/storage';
import { StorageFileRun } from '../src/simulator/storageFileRun';

const capacity = 8 * 1024 ** 3;
const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
const cmd = (value: string) => [...text(value), 13];
const cat = () => cmd('cat /sd/lab.txt');
const monitor = () => [...cmd('monitor'), 131, 133];
const edit = () => cmd('edit /sd/lab.txt');
const frame = (value: number, cursor = 0) => {
  const pixels = Buffer.alloc(64800, value);
  pixels.fill(cursor, 104 * 480, 112 * 480);
  return pixels.toString('base64');
};
function observed(
  overrides: Partial<StorageSnapshot> = {},
  bootStep = 0,
): DiagnosticSnapshot {
  return {
    bootStep,
    faults: 0,
    degraded: 0,
    overwritten: 0,
    events: [],
    storage: {
      state: 1,
      managerState: 0,
      result: 0,
      present: true,
      readFault: false,
      metadataFault: false,
      cleanupFault: false,
      active: false,
      confirming: false,
      allowed: false,
      total: null,
      free: null,
      ...overrides,
    },
  };
}
const used = (bytes: number) =>
  observed({
    active: true,
    managerState: 1,
    allowed: true,
    total: capacity,
    free: capacity - bytes,
  });
const steps = [
  { keys: [13, ...monitor()], snapshot: used(383), pixels: frame(1) },
  {
    keys: [27, 27, ...cmd('touch /sd/lab.txt'), ...cat()],
    snapshot: observed(),
    pixels: frame(2),
  },
  {
    keys: [...edit(), ...text('LAB-OK'), 133, 13, 27, ...cat()],
    snapshot: observed(),
    pixels: frame(3),
  },
  { keys: monitor(), snapshot: used(389), pixels: frame(4) },
  {
    keys: [27, 27, ...edit(), 129, 88, 155],
    snapshot: observed({ metadataFault: true }),
    pixels: frame(5),
  },
  {
    keys: [133, 13],
    snapshot: observed({ metadataFault: true }),
    pixels: frame(6),
  },
  { keys: [156, 27, 27, ...cat()], snapshot: observed(), pixels: frame(3, 5) },
  {
    keys: [153, ...cat()],
    snapshot: observed({ readFault: true }),
    pixels: frame(7),
  },
  { keys: [154, ...cat()], snapshot: observed(), pixels: frame(3, 6) },
  { keys: monitor(), snapshot: used(389), pixels: frame(4) },
];
function start() {
  const run = new StorageFileRun();
  run.start();
  run.acknowledge(frame(0), observed({}, 2));
  expect(run.next()).toBeUndefined();
  run.acknowledge(frame(1), observed());
  return run;
}
function stepAt(stage: number) {
  const step = steps[stage];
  if (!step) throw new Error('test stage absent');
  return step;
}
function advance(
  run: StorageFileRun,
  stage: number,
  final = stepAt(stage).snapshot,
  bitmap = stepAt(stage).pixels,
) {
  const { keys } = stepAt(stage);
  for (let i = 0; i < keys.length; i++) {
    expect(run.next()).toBe(keys[i]);
    expect(run.next()).toBeUndefined();
    run.acknowledge(
      i === keys.length - 1 ? bitmap : frame(8),
      i === keys.length - 1 ? final : observed(),
    );
  }
}
it('observes fixed RAM file workflow, exact six-byte used delta and identical readback region after save/read failures; ignores cursor blinking', () => {
  const run = start();
  for (let i = 0; i < steps.length; i++) advance(run, i);
  expect(run.snapshot).toMatchObject({
    status: 'passed',
    total: steps.flatMap((s) => s.keys).length,
    acknowledged: steps.flatMap((s) => s.keys).length,
    usedDelta: 6,
  });
  expect(run.snapshot.observations.map((o) => o.id)).toEqual([
    'baseline',
    'empty',
    'savedRead',
    'savedSpace',
    'writeFault',
    'failedSave',
    'preserved',
    'readFault',
    'readRecovered',
    'finalSpace',
  ]);
  expect(run.next()).toBeUndefined();
});
it('stops before modification when baseline evidence is invalid, and refuses false saved-byte delta', () => {
  let run = start();
  advance(run, 0, observed());
  expect(run.snapshot.status).toBe('failed');
  expect(run.next()).toBeUndefined();
  run = start();
  for (let i = 0; i < 3; i++) advance(run, i);
  advance(run, 3, used(383));
  expect(run.snapshot).toMatchObject({
    status: 'failed',
    failure: 'savedSpace',
  });
  expect(run.next()).toBeUndefined();
});
it('does not confirm the failed-save attempt until the injected metadata fault is observed, or accept mismatched preservation and read recovery', () => {
  for (const stage of [4, 6, 7, 8, 9]) {
    const run = start();
    for (let i = 0; i < stage; i++) advance(run, i);
    advance(
      run,
      stage,
      stage === 4
        ? observed()
        : stage === 9
          ? used(390)
          : stepAt(stage).snapshot,
      stage === 6 || stage === 8
        ? frame(99)
        : stage === 7
          ? frame(3)
          : stepAt(stage).pixels,
    );
    expect(run.snapshot.status).toBe('failed');
    expect(run.next()).toBeUndefined();
  }
});
it('cancellation and protocol failure do not dispatch or count late ACKs', () => {
  const run = start();
  expect(run.next()).toBe(13);
  run.cancel();
  run.acknowledge(frame(2), observed());
  expect(run.snapshot).toMatchObject({ status: 'cancelled', acknowledged: 0 });
  expect(run.next()).toBeUndefined();
  run.start();
  run.acknowledge(frame(2), undefined);
  expect(run.snapshot).toMatchObject({ status: 'failed', failure: 'bridge' });
  run.start();
  run.fail('bridge');
  expect(run.snapshot.status).toBe('failed');
});
