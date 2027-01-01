import { expect, it } from 'vitest';

import { StandbyRun } from '../src/simulator/standbyRun';

const frame = (value: number) => Buffer.alloc(64800, value).toString('base64');
const menu = frame(5),
  battery = frame(6),
  selected = frame(7),
  dark = frame(0),
  locked = frame(8),
  other = frame(9);
function observation(index: number) {
  if (index === 12 || index === 32) return menu;
  if (index === 17) return battery;
  if (index === 19) return selected;
  if (index >= 20 && index <= 24) return dark;
  if (index === 25) return locked;
  return other;
}
it('uses only the fixed demo route, waits for each ACK and proves the wake key is consumed by exact authenticated return', () => {
  const run = new StandbyRun();
  run.start();
  run.acknowledge(other); // initial unsolicited boot frame is not a request ACK
  const keys = [];
  for (let i = 1; i <= 32; i++) {
    keys.push(run.next());
    expect(run.next()).toBeUndefined();
    run.acknowledge(observation(i));
  }
  expect(keys).toEqual([
    ...Array<number>(9).fill(1),
    131,
    131,
    131,
    13,
    130,
    130,
    130,
    13,
    131,
    131,
    13,
    1,
    1,
    1,
    1,
    115,
    115,
    116,
    117,
    100,
    105,
    111,
    13,
  ]);
  expect(run.snapshot).toMatchObject({
    status: 'passed',
    acknowledged: 32,
    total: 32,
    observations: [
      { id: 'reference', ack: 12 },
      { id: 'selection', ack: 19 },
      { id: 'dark', ack: 20 },
      { id: 'idle', ack: 24 },
      { id: 'wake', ack: 25 },
      { id: 'resume', ack: 32 },
    ],
  });
  expect(run.next()).toBeUndefined();
});
it('fails before any demo PIN when the bridge lacks the explicit dark standby or dark idle is interrupted', () => {
  for (const failure of [19, 20, 22, 25]) {
    const run = new StandbyRun();
    run.start();
    for (let i = 1; i <= failure; i++) {
      expect(run.next()).toBeDefined();
      run.acknowledge(
        i === failure
          ? i === 19
            ? battery
            : i === 25
              ? menu
              : other
          : observation(i),
      );
    }
    expect(run.snapshot.status).toBe('failed');
    expect(run.next()).toBeUndefined();
  }
});
it('never accepts a different final frame as authentication, and cancellation or transport failure is terminal', () => {
  const run = new StandbyRun();
  run.start();
  for (let i = 1; i <= 32; i++) {
    run.next();
    run.acknowledge(i === 32 ? locked : observation(i));
  }
  expect(run.snapshot.status).toBe('failed');
  expect(run.snapshot.observations.at(-1)?.id).toBe('wake');
  run.start();
  run.next();
  run.cancel();
  run.acknowledge(other);
  expect(run.snapshot).toMatchObject({
    status: 'cancelled',
    acknowledged: 0,
    observations: [],
  });
  run.start();
  run.next();
  run.fail('bridge');
  run.acknowledge(other);
  expect(run.snapshot).toMatchObject({
    status: 'failed',
    failure: 'bridge',
    acknowledged: 0,
  });
  expect(run.next()).toBeUndefined();
});
