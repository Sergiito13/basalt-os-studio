import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import {
  cleanupResult,
  parseDiramMetrics,
  parseFirmwareMetrics,
  parseTestMetrics,
  readDiramMetrics,
  readFirmwareMetrics,
  readMemorySections,
  readTestMetrics,
} from '../src/build/buildResults';

const firmware =
  'Factory app: 985904 / 1048576 bytes, free 62672 bytes (5.98%); minimum 32768 bytes';
const junit =
  '<?xml version="1.0" encoding="UTF-8"?>\n<testsuite name="fixture" tests="3" failures="1" disabled="0" skipped="1" time="0.1">\n<testcase />';

it('validates actual app and slot arithmetic including a negative margin', () => {
  expect(parseFirmwareMetrics(firmware)).toEqual({
    image: 985904,
    capacity: 1048576,
    remaining: 62672,
    minimum: 32768,
  });
  expect(
    parseFirmwareMetrics(
      'Factory app: 101 / 100 bytes, free -1 bytes (-1.00%); minimum 10 bytes',
    ),
  ).toEqual({ image: 101, capacity: 100, remaining: -1, minimum: 10 });
  for (const input of [
    '',
    firmware.replace('62672', '1'),
    firmware.replace('5.98', '10.00'),
    firmware.replace('32768', '2000000'),
    'Factory app: 0 / 0 bytes, free 0 bytes (0.00%); minimum 0 bytes',
  ])
    expect(parseFirmwareMetrics(input)).toBeUndefined();
});

it('only parses bounded CTest summary fields, not XML content or stale arbitrary text', () => {
  expect(parseTestMetrics(junit)).toEqual({
    tests: 3,
    failed: 1,
    skipped: 1,
    disabled: 0,
  });
  for (const input of [
    '<other tests="3">',
    '<!DOCTYPE x SYSTEM "remote"><testsuite tests="3" failures="1" skipped="0" disabled="0">',
    junit.replace('failures="1"', 'failures="5"'),
    junit.replace('tests="3"', 'tests="3" tests="3"'),
    junit.replace('skipped="1"', ''),
  ])
    expect(parseTestMetrics(input)).toBeUndefined();
});

it('reads only the isolated expected files and never removes other paths', async () => {
  const parent = await realpath(tmpdir());
  const root = await mkdtemp(join(parent, 'basalt-studio-result-'));
  const other = await mkdtemp(join(parent, 'other-result-'));
  try {
    expect(await readFirmwareMetrics(root)).toBeUndefined();
    expect(await readDiramMetrics(root)).toBeUndefined();
    await mkdir(join(root, 'metrics.txt'));
    expect(await readFirmwareMetrics(root)).toBeUndefined();
    expect(await readDiramMetrics(root)).toBeUndefined();
    await rm(join(root, 'metrics.txt'), { recursive: true });
    await writeFile(join(root, 'metrics.txt'), firmware);
    expect(await readFirmwareMetrics(root)).toMatchObject({ remaining: 62672 });
    await writeFile(join(root, 'metrics.txt'), firmware + ' '.repeat(300));
    expect(await readFirmwareMetrics(root)).toBeUndefined();
    expect(await readDiramMetrics(root)).toBeUndefined();
    await writeFile(join(root, 'diram.txt'), '| DIRAM | 25 | 25 | 75 | 100 |');
    expect(await readDiramMetrics(root)).toMatchObject({
      used: 25,
      remaining: 75,
    });
    expect(await readMemorySections(root)).toBeUndefined();
    await writeFile(
      join(root, 'memory-sections.txt'),
      '| DIRAM | 25 | 25 | 75 | 100 |\n| .data | 25 | 25 | | |',
    );
    expect(await readMemorySections(root)).toEqual([
      {
        name: 'DIRAM',
        used: 25,
        capacity: 100,
        remaining: 75,
        sections: [{ name: '.data', bytes: 25 }],
      },
    ]);
    await writeFile(join(root, 'memory-sections.txt'), 'x'.repeat(17000));
    expect(await readMemorySections(root)).toBeUndefined();
    await writeFile(join(root, 'tests.xml'), junit + ' '.repeat(10000));
    expect(await readTestMetrics(root)).toMatchObject({ tests: 3 });
    await expect(cleanupResult(other)).rejects.toThrow('Unrecognized');
  } finally {
    await cleanupResult(root);
    await rm(other, { recursive: true, force: true });
  }
});

it('accepts linked DIRAM table rows only when byte counts and rounded percent agree', () => {
  expect(
    parseDiramMetrics('│ DIRAM │ 175104 │ 51.28 │ 166360 │ 341464 │'),
  ).toEqual({ used: 175104, remaining: 166360, capacity: 341464 });
  expect(parseDiramMetrics('| DIRAM | 25 | 25.00 | 75 | 100 |')).toEqual({
    used: 25,
    remaining: 75,
    capacity: 100,
  });
  for (const row of [
    '',
    '| IRAM | 25 | 25 | 75 | 100 |',
    '| DIRAM | 25 | 25 | 74 | 100 |',
    '| DIRAM | 25 | 20 | 75 | 100 |',
    '| DIRAM | 0 | 0 | 0 | 0 |',
  ])
    expect(parseDiramMetrics(row)).toBeUndefined();
});
