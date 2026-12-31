import { expect, it } from 'vitest';

import { ReplaySequenceStore, TestReplay } from '../src/simulator/testReplay';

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

it('replays a bounded immutable custom route, rejects invalid routes and preserves pending ACK', () => {
  const run = new TestReplay();
  for (const bad of [
    [],
    [13],
    [27],
    [49],
    [132],
    [129.5],
    Array(25).fill(128),
    Array(2),
  ]) {
    expect(run.startCustom(bad)).toBe(false);
  }
  const route = [131, 129, 128, 130];
  expect(run.startCustom(route)).toBe(true);
  route[0] = 13;
  expect(run.next()).toBe(131);
  expect(run.startCustom([128])).toBe(false);
  expect(run.next()).toBeUndefined();
  run.acknowledge();
  expect(run.next()).toBe(129);
  run.cancel();
  run.acknowledge();
  expect(run.snapshot).toEqual({ status: 'cancelled', completed: 1, total: 4 });
  expect(run.next()).toBeUndefined();
  expect(run.startCustom(Array(24).fill(128))).toBe(true);
});

it('rejects malformed or unavailable persisted routes without echoing extra data', async () => {
  let saved: unknown = { version: 1, steps: [13] };
  const writes: unknown[] = [];
  const store = new ReplaySequenceStore({
    get: () => saved,
    update: (_key, value) => {
      writes.push(value);
      saved = value;
      return Promise.resolve();
    },
  });
  expect(store.load()).toEqual([]);
  saved = { version: 2, steps: [128] };
  expect(store.load()).toEqual([]);
  saved = { version: 1, steps: [128], secret: 'irrelevant' };
  expect(store.load()).toEqual([]);
  expect(await store.save([49])).toBe(false);
  expect(writes).toEqual([]);
  expect(await store.save([129, 131])).toBe(true);
  expect(writes).toEqual([{ version: 1, steps: [129, 131] }]);
  const loaded = store.load();
  loaded[0] = 128;
  expect(store.load()).toEqual([129, 131]);
  const absent = new ReplaySequenceStore();
  expect(absent.available).toBe(false);
  expect(absent.load()).toEqual([]);
  expect(await absent.save([128])).toBe(false);
});

it('serializes explicit saves and allows recovery after a rejected storage write', async () => {
  let fail: (() => void) | undefined;
  let attempt = 0;
  const store = new ReplaySequenceStore({
    get: () => {
      throw new Error('unavailable');
    },
    update: () =>
      ++attempt === 1
        ? new Promise<void>((_resolve, reject) => {
            fail = () => reject(new Error('write failed'));
          })
        : Promise.resolve(),
  });
  expect(store.load()).toEqual([]);
  const first = store.save([128]);
  expect(await store.save([129])).toBe(false);
  fail?.();
  expect(await first).toBe(false);
  expect(await store.save([131])).toBe(true);
});
