import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import {
  buildFingerprint,
  decodePerformance,
  PerformanceComparison,
  PerformanceRun,
  totalRequests,
} from '../src/simulator/performance';

const snapshot = { renderUs: 1500, dispatchUs: 500, peakKiB: 4096 };

it('validates BSF7 timing units, including unavailable resident memory', () => {
  const b = Buffer.alloc(12);
  b.writeUInt32LE(1500, 0);
  b.writeUInt32LE(500, 4);
  b.writeUInt32LE(4096, 8);
  expect(decodePerformance(b)).toEqual(snapshot);
  b.writeUInt32LE(0xffffffff, 8);
  expect(decodePerformance(b).peakKiB).toBeNull();
  b.writeUInt32LE(0xffffffff, 4);
  expect(() => decodePerformance(b)).toThrow('Invalid timing');
  b.writeUInt32LE(0, 4);
  b.writeUInt32LE(0xffffffff, 0);
  expect(() => decodePerformance(b)).toThrow('Invalid timing');
  expect(() => decodePerformance(b.subarray(0, 11))).toThrow(
    'Invalid performance',
  );
});

it('collects exactly 20 measured samples after four warmups, computes nearest-rank percentiles and throughput', () => {
  const run = new PerformanceRun();
  const build = new PerformanceComparison();
  expect(run.result()).toBeUndefined();
  for (let i = 0; i < totalRequests; i++) {
    expect(run.nextKey()).toBe(i % 2 === 0 ? 131 : 130);
    run.observe(
      { ...snapshot, peakKiB: i === totalRequests - 1 ? 5120 : 4096 },
      i * 10,
      i * 10 + 5,
    );
  }
  expect(run.done).toBe(true);
  expect(run.progress).toBe(24);
  expect(run.nextKey()).toBeUndefined();
  const result = run.result();
  expect(result).toEqual({
    workload: 'menu-up-down-v1',
    samples: 20,
    keyboardMs: { p50: 5, p95: 5, max: 5 },
    nativeRenderMs: { p50: 1.5, p95: 1.5, max: 1.5 },
    nativeDispatchMs: { p50: 0.5, p95: 0.5, max: 0.5 },
    responsesPerSecond: (20 * 1000) / 195,
    peakKiB: 5120,
  });
  run.observe(snapshot, 250, 255);
  expect(run.progress).toBe(24);
  if (!result) throw new Error('Missing result');
  build.observe('first', result);
  build.observe('second', result);
  expect(build.latest?.build).toBe('second');
  expect(build.previous?.build).toBe('first');
});

it('never returns partial or cancelled samples, and reports N/D for unknown memory', () => {
  const hidden = new PerformanceRun();
  hidden.observe(snapshot, 0, 1);
  hidden.cancel();
  expect(hidden.nextKey()).toBeUndefined();
  expect(hidden.result()).toBeUndefined();
  const invalid = new PerformanceRun();
  invalid.observe(snapshot, 0, 0);
  expect(invalid.done).toBe(true);
  expect(invalid.result()).toBeUndefined();
  const run = new PerformanceRun();
  for (let i = 0; i < totalRequests; i++)
    run.observe({ ...snapshot, peakKiB: null }, i * 10, i * 10 + 1);
  expect(run.result()?.peakKiB).toBeNull();
});

it('identifies the executable by actual content, never its path', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-performance-'));
  try {
    const executable = join(root, 'fixture');
    await writeFile(executable, 'abc');
    expect(await buildFingerprint(executable)).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
    await writeFile(executable, 'def');
    expect(await buildFingerprint(executable)).not.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
