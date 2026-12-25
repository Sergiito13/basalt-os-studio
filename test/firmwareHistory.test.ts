import { expect, it, vi } from 'vitest';

import {
  checkoutKey,
  compareHistory,
  FirmwareHistory,
  historyKey,
  historyLimit,
  profileLimit,
  restoreHistory,
  validDiram,
  validFirmware,
} from '../src/build/firmwareHistory';
import { type BuildRecord } from '../src/core/buildTypes';

const record = (overrides: Partial<BuildRecord> = {}): BuildRecord => ({
  project: 'file:///private/project-A',
  name: 'Sensitive checkout name',
  operation: 'interactive',
  status: 'passed',
  firmware: { image: 70, capacity: 100, remaining: 30, minimum: 10 },
  diram: { used: 20, capacity: 100, remaining: 80 },
  ...overrides,
});
it('keeps bounded terminal firmware results per checkout/profile and globally', () => {
  const history = new FirmwareHistory();
  for (let i = 0; i < 10; i++) history.add(record(), i);
  expect(
    history.list(record().project, 'interactive').map((r) => r.time),
  ).toEqual([9, 8, 7, 6, 5]);
  history.add(record({ operation: 'smoke' }), 10);
  history.add(record({ operation: 'hostBuild' }), 11);
  history.add(record({ status: 'running' }), 12);
  expect(history.list(record().project, 'interactive')).toHaveLength(
    profileLimit,
  );
  expect(history.list(record().project, 'smoke')).toHaveLength(1);
  for (let i = 0; i < 100; i++)
    history.add(record({ project: 'p' + i }), 20 + i);
  expect(history.list('p0', 'interactive')).toHaveLength(0);
  expect(history.list('p40', 'interactive')).toHaveLength(1);
  expect(history.list('p99', 'interactive')).toHaveLength(1);
  expect(
    Array.from(
      { length: 100 },
      (_, i) => history.list('p' + i, 'interactive').length,
    ).reduce((a, b) => a + b, 0),
  ).toBe(historyLimit);
});
it('restores only bounded typed state, strips arbitrary values, preserves terminal status and clears selected project', async () => {
  let saved: unknown;
  const store = {
    get: vi.fn(() => saved),
    update: vi.fn((_key: string, value: unknown) => {
      saved = value;
      return Promise.resolve();
    }),
  };
  const history = new FirmwareHistory(store);
  history.add(record({ status: 'failed', reason: 'secret error path' }), 1);
  history.add(record({ status: 'cancelled' }), 2);
  history.add(record({ project: 'other', operation: 'diagnostics' }), 3);
  await vi.waitFor(() => expect(store.update).toHaveBeenCalledTimes(3));
  expect(store.update).toHaveBeenLastCalledWith(historyKey, expect.any(Array));
  expect(JSON.stringify(saved)).not.toContain('private');
  expect(JSON.stringify(saved)).not.toContain('Sensitive');
  expect(JSON.stringify(saved)).not.toContain('secret');
  const reopened = new FirmwareHistory(store);
  expect(reopened.list(record().project, 'interactive')).toMatchObject([
    { status: 'cancelled', time: 2 },
    { status: 'failed', time: 1 },
  ]);
  expect(
    reopened.list(record().project, 'interactive')[0]?.firmware,
  ).toBeUndefined();
  reopened.clear(record().project);
  expect(reopened.list(record().project, 'interactive')).toEqual([]);
  expect(reopened.list('other', 'diagnostics')).toHaveLength(1);
  await vi.waitFor(() => expect(store.update).toHaveBeenCalledTimes(4));
});
it('skips failed, missing and invalid observations and compares only compatible successful measurements', () => {
  const h = new FirmwareHistory();
  const project = record().project;
  h.add(record(), 1);
  h.add(
    record({
      status: 'failed',
      firmware: { image: 95, capacity: 100, remaining: 5, minimum: 10 },
    }),
    2,
  );
  h.add(
    record({
      firmware: { image: 80, capacity: 100, remaining: 99, minimum: 10 },
    }),
    3,
  );
  h.add(
    record({
      firmware: { image: 75, capacity: 100, remaining: 25, minimum: 10 },
      diram: { used: 15, capacity: 100, remaining: 85 },
    }),
    4,
  );
  h.add(record({ status: 'cancelled' }), 5);
  const c = compareHistory(h.list(project, 'interactive'));
  expect(c).toMatchObject({
    newest: { time: 4 },
    previous: { time: 1 },
    flash: { image: 5, remaining: -5, capacity: 100 },
    diram: { used: -5, remaining: 5, capacity: 100 },
  });
  h.add(
    record({
      firmware: { image: 75, capacity: 200, remaining: 125, minimum: 10 },
      diram: { used: 15, capacity: 200, remaining: 185 },
    }),
    6,
  );
  expect(compareHistory(h.list(project, 'interactive'))?.flash).toBeUndefined();
  expect(compareHistory(h.list(project, 'interactive'))?.diram).toBeUndefined();
  expect(
    compareHistory([
      ...h.list(project, 'interactive').slice(0, 1),
      ...h.list('other', 'interactive'),
    ]),
  ).toBeUndefined();
  h.add(record({ project: 'other' }), 7);
  expect(
    compareHistory([
      ...h.list(project, 'interactive').slice(0, 1),
      ...h.list('other', 'interactive'),
    ]),
  ).toBeUndefined();
});
it('rejects invalid storage identifiers and arithmetic without freezing on oversize input', () => {
  const good = {
    checkout: checkoutKey('p'),
    profile: 'smoke',
    status: 'passed',
    time: 1,
    firmware: { image: 70, capacity: 100, remaining: 30, minimum: 10 },
  };
  const restored = restoreHistory([
    null,
    {},
    [],
    { ...good, checkout: 'file:///private' },
    { ...good, time: -1 },
    { ...good, profile: 'unknown' },
    { ...good, status: 'running' },
    {
      ...good,
      firmware: { image: 70, capacity: 100, remaining: 999, minimum: 10 },
      reason: 'secret',
    },
    good,
  ]);
  expect(restored).toEqual([
    { checkout: good.checkout, profile: 'smoke', status: 'passed', time: 1 },
    good,
  ]);
  expect(restoreHistory(Array.from({ length: 1000 }, () => good))).toHaveLength(
    profileLimit,
  );
  expect(restoreHistory({})).toEqual([]);
  for (const x of [
    undefined,
    {},
    { image: 0, capacity: 100, remaining: 100, minimum: 10 },
    { image: 90, capacity: 100, remaining: 10, minimum: 101 },
    { image: 90, capacity: 100, remaining: 9, minimum: 10 },
  ])
    expect(validFirmware(x)).toBeUndefined();
  for (const x of [
    null,
    { used: -1, capacity: 100, remaining: 101 },
    { used: 101, capacity: 100, remaining: -1 },
    { used: 1, capacity: 10, remaining: 8 },
  ])
    expect(validDiram(x)).toBeUndefined();
});
it('keeps the session history usable when workspace storage update fails', async () => {
  const storage = {
    get: () => undefined,
    update: vi.fn(() => Promise.reject(new Error('fixture'))),
  };
  const history = new FirmwareHistory(storage);
  history.add(record(), 1);
  history.add(record(), 2);
  await vi.waitFor(() => expect(storage.update).toHaveBeenCalledTimes(2));
  expect(history.list(record().project, 'interactive')).toHaveLength(2);
});
