import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import {
  MetricsHistory,
  MetricsStream,
  parseMetrics,
} from '../src/serial/metrics';
import { sha256 } from '../src/setup/artifact';
const sample = {
  ms: 2000,
  heap: 50000,
  heapMin: 40000,
  tempDeciC: 430,
  batteryMv: null,
  wifi: 'idle',
  ble: 'unavailable',
  tasks: [[1, 'app_main', 2048]],
  tasksComplete: false,
  reset: 'power_on',
};
const line = (value: unknown) =>
  Buffer.from('BSM1 ' + JSON.stringify(value) + '\n', 'ascii');
it('accepts exact fixed schema only, including unavailable sensor and partial tasks', () => {
  expect(parseMetrics(line(sample))).toEqual(sample);
  for (const invalid of [
    { ...sample, heapMin: 55000 },
    { ...sample, ms: -1 },
    { ...sample, tempDeciC: 1251 },
    { ...sample, batteryMv: 10001 },
    { ...sample, wifi: 'private SSID' },
    { ...sample, tasks: [[1, 'PRIVATE', 10]] },
    {
      ...sample,
      tasks: [
        [1, 'app_main', 10],
        [1, 'idle0', 5],
      ],
    },
    { ...sample, extra: 'private' },
    { ...sample, tasksComplete: 'true' },
    { ...sample, reset: 'secret' },
  ])
    expect(parseMetrics(line(invalid))).toBeUndefined();
  expect(
    parseMetrics(
      Buffer.from(
        line(sample).toString().replace('"ms":2000', '"ms":2000,"ms":2000'),
      ),
    ),
  ).toBeUndefined();
  expect(
    parseMetrics(Buffer.from('BSM1 ' + JSON.stringify(sample))),
  ).toBeUndefined();
});
it('parses fragmented frames, ignores non-metrics/private logs and recovers after oversized candidate', () => {
  const rows: unknown[] = [];
  const stats: string[] = [];
  const stream = new MetricsStream(
    (value) => rows.push(value),
    (kind) => stats.push(kind),
  );
  const bytes = line(sample);
  stream.push(Buffer.from('INFO private credentials\nBS'));
  stream.push(bytes.subarray(2, 7));
  stream.push(bytes.subarray(7));
  stream.push(Buffer.from('BSM1 ' + 'x'.repeat(1200)));
  stream.push(Buffer.from('\n'));
  stream.push(line({ ...sample, ms: 4000 }));
  expect(rows).toEqual([sample, { ...sample, ms: 4000 }]);
  expect(stats).toEqual(['oversized']);
});
it('bounds history, marks gaps and boot epoch changes (never invents missing samples)', () => {
  const history = new MetricsHistory();
  history.start();
  for (let i = 0; i < 310; i++)
    history.accept(
      { ...sample, ms: i * 2000 } as NonNullable<
        ReturnType<typeof parseMetrics>
      >,
      i * 2000,
    );
  expect(history.snapshot(618000, true).samples).toHaveLength(300);
  expect(history.snapshot(618000, true).evicted).toBe(10);
  history.accept(
    { ...sample, ms: 10 } as NonNullable<ReturnType<typeof parseMetrics>>,
    620000,
  );
  history.accept(
    { ...sample, ms: 10010 } as NonNullable<ReturnType<typeof parseMetrics>>,
    630000,
  );
  const snapshot = history.snapshot(630000, true);
  expect(snapshot.resets).toBe(1);
  expect(snapshot.gaps).toBe(1);
  expect(snapshot.samples.at(-1)?.epoch).toBe(1);
  expect(history.snapshot(637000, true).state).toBe('stale');
  expect(history.snapshot(637000, false).state).toBe('disconnected');
});

it('matches firmware-authored BSM1 golden fixture byte for byte', () => {
  const raw = readFileSync('protocol/bsm1-contract.json');
  expect(sha256(raw)).toBe(
    'c7ed8d5490b9aa515eeb756a14f7f09628505dddbf4b3d39407dff0f058cea0c',
  );
  const contract = JSON.parse(raw.toString('utf8')) as {
    validLines: string[];
    invalidLines: string[];
  };
  expect(contract.validLines).toHaveLength(2);
  expect(contract.invalidLines).toHaveLength(18);
  for (const line of contract.validLines)
    expect(parseMetrics(Buffer.from(line, 'ascii'))).toBeDefined();
  for (const line of contract.invalidLines)
    expect(parseMetrics(Buffer.from(line, 'utf8'))).toBeUndefined();
});
