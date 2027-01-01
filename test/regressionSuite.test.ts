import { expect, it } from 'vitest';

import { RegressionSuite, suiteRoutes } from '../src/simulator/regressionSuite';

it('validates a bounded ordered collection of known sources and copies directions', () => {
  const draft = [128, 131];
  const routes = [
    { kind: 'vertical' },
    { kind: 'draft', steps: draft },
    { kind: 'saved', steps: [130] },
  ];
  const valid = suiteRoutes(routes);
  draft[0] = 13;
  expect(valid).toEqual([
    { kind: 'vertical' },
    { kind: 'draft', steps: [128, 131] },
    { kind: 'saved', steps: [130] },
  ]);
  for (const bad of [
    [],
    null,
    {},
    [{ kind: 'other' }],
    [{ kind: 'horizontal', steps: [128] }],
    [{ kind: 'draft', steps: [13] }],
    [{ kind: 'draft', steps: [128], secret: 'no' }],
    [{ kind: 'saved', steps: Array(25).fill(128) }],
    Array(7).fill({ kind: 'vertical' }),
    Array(2),
  ]) {
    expect(suiteRoutes(bad)).toBeUndefined();
  }
});

it('advances across sequences strictly by ACK, without counting an unsolicited ACK', () => {
  const run = new RegressionSuite();
  expect(run.snapshot).toEqual({ status: 'idle', rows: [] });
  const route = [131, 130];
  expect(
    run.start([
      { kind: 'draft', steps: route },
      { kind: 'horizontal' },
      { kind: 'saved', steps: [128] },
    ]),
  ).toBe(true);
  route[0] = 13;
  expect(run.start([{ kind: 'vertical' }])).toBe(false);
  run.acknowledge();
  expect(run.snapshot.rows[0]).toMatchObject({
    status: 'running',
    completed: 0,
    total: 2,
  });
  const sent = [];
  for (const key of [131, 130, 129, 128, 129, 128, 129, 128, 128]) {
    expect(run.next()).toBe(key);
    sent.push(key);
    expect(run.next()).toBeUndefined();
    run.acknowledge();
  }
  expect(sent).toHaveLength(9);
  expect(run.snapshot).toEqual({
    status: 'completed',
    rows: [
      { kind: 'draft', total: 2, completed: 2, status: 'acknowledged' },
      { kind: 'horizontal', total: 6, completed: 6, status: 'acknowledged' },
      { kind: 'saved', total: 1, completed: 1, status: 'acknowledged' },
    ],
  });
  run.acknowledge();
  expect(run.next()).toBeUndefined();
  expect(run.start([{ kind: 'vertical' }])).toBe(true);
});

it('never upgrades a cancelled or failed in-flight row; remaining rows are skipped', () => {
  const run = new RegressionSuite();
  const routes = [
    { kind: 'draft', steps: [131] },
    { kind: 'saved', steps: [128, 129] },
    { kind: 'vertical' },
  ];
  expect(run.start(routes)).toBe(true);
  expect(run.next()).toBe(131);
  run.acknowledge();
  expect(run.next()).toBe(128);
  run.acknowledge();
  expect(run.next()).toBe(129);
  run.cancel();
  run.acknowledge();
  expect(run.snapshot).toMatchObject({
    status: 'cancelled',
    rows: [
      { status: 'acknowledged', completed: 1 },
      { status: 'cancelled', completed: 1 },
      { status: 'skipped', completed: 0 },
    ],
  });
  expect(run.next()).toBeUndefined();
  expect(run.start(routes)).toBe(true);
  run.next();
  run.fail('diagnostics');
  run.acknowledge();
  expect(run.snapshot).toMatchObject({
    status: 'failed',
    reason: 'diagnostics',
    rows: [
      { status: 'failed', completed: 0 },
      { status: 'skipped', completed: 0 },
      { status: 'skipped', completed: 0 },
    ],
  });
  expect(run.next()).toBeUndefined();
});
