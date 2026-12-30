import { expect, it } from 'vitest';

import { TestReplay } from '../src/simulator/testReplay';

it('advances fixed navigation only after acknowledgement and completes exactly once', () => {
  const run = new TestReplay();
  expect(run.snapshot).toEqual({ status: 'idle', completed: 0, total: 0 });
  expect(run.start('vertical')).toBe(true);
  expect(run.start('horizontal')).toBe(false);
  const sent = [];
  for (let index = 0; index < 6; index++) {
    sent.push(run.next());
    expect(run.next()).toBeUndefined();
    expect(run.snapshot.completed).toBe(index);
    run.acknowledge();
  }
  expect(sent).toEqual([131, 130, 131, 130, 131, 130]);
  expect(run.snapshot).toEqual({ status: 'completed', completed: 6, total: 6 });
  run.acknowledge();
  expect(run.next()).toBeUndefined();
  expect(run.start('horizontal')).toBe(true);
  expect(run.next()).toBe(129);
});

it('cancels without reporting a pending key as completed or sending another', () => {
  const run = new TestReplay();
  run.cancel();
  expect(run.start('horizontal')).toBe(true);
  expect(run.next()).toBe(129);
  run.cancel();
  run.acknowledge();
  expect(run.snapshot).toEqual({ status: 'cancelled', completed: 0, total: 6 });
  expect(run.next()).toBeUndefined();
  expect(run.start('vertical')).toBe(true);
  expect(run.next()).toBe(131);
});
