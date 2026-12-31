import { expect, it } from 'vitest';

import { FirmwareHistory } from '../src/build/firmwareHistory';
import {
  consistentMemorySections,
  parseMemorySections,
  validMemorySections,
} from '../src/build/memorySections';
import { memoryAnalyzerHtml } from '../src/views/memoryAnalyzerHtml';

// Real ESP-IDF 5.5.4 format, BasaltOS CI 52516260263 / interactive job 162474109715.
const table = [
  '│ Flash Code          │       719914 │          │                │               │',
  '│    .text            │       719914 │          │                │               │',
  '│ Flash Data          │       170648 │          │                │               │',
  '│    .rodata          │       170392 │          │                │               │',
  '│    .appdesc         │          256 │          │                │               │',
  '│ DIRAM               │       144463 │    42.27 │         197297 │        341760 │',
  '│    .text            │        86663 │    25.36 │                │               │',
  '│    .data            │        31936 │     9.34 │                │               │',
  '│    .bss             │        25864 │     7.57 │                │               │',
  '│ IRAM                │        16384 │    100.0 │              0 │         16384 │',
  '│    .text            │        15356 │    93.73 │                │               │',
  '│    .vectors         │         1028 │     6.27 │                │               │',
].join('\n');

it('parses observed IDF regions and repeated names without combining distinct regions', () => {
  const regions = parseMemorySections(table);
  expect(regions).toHaveLength(4);
  expect(regions?.[0]).toMatchObject({
    name: 'Flash Code',
    used: 719914,
    sections: [{ name: '.text', bytes: 719914 }],
  });
  expect(regions?.[0]?.capacity).toBeUndefined();
  expect(regions?.[2]).toMatchObject({
    name: 'DIRAM',
    used: 144463,
    capacity: 341760,
    remaining: 197297,
    sections: [
      { name: '.text', bytes: 86663 },
      { name: '.data', bytes: 31936 },
      { name: '.bss', bytes: 25864 },
    ],
  });
  expect(validMemorySections(regions)).toEqual(regions);
});

it('rejects invalid rows, partial collection, duplicate regions, oversized or untrusted section names', () => {
  expect(
    parseMemorySections(table.replace('144463', '144464')),
  ).toBeUndefined();
  expect(parseMemorySections(table.replace('31936', '31937'))).toBeUndefined();
  expect(parseMemorySections(table + '\n' + table)).toBeUndefined();
  expect(parseMemorySections(table + '\n' + 'x'.repeat(16000))).toBeUndefined();
  expect(
    parseMemorySections(table.replace('.data', '<script>')),
  ).toBeUndefined();
  expect(
    validMemorySections([
      { name: 'DIRAM', used: 1, sections: [{ name: '.data', bytes: 2 }] },
    ]),
  ).toBeUndefined();
});

it('reuses bounded history, shows measured Flash reserve warnings and linked RAM semantics', () => {
  const history = new FirmwareHistory();
  const project = 'private/fixture';
  const base = {
    project,
    name: 'fixture',
    operation: 'interactive' as const,
    status: 'failed' as const,
  };
  history.add(
    {
      ...base,
      firmware: { image: 95, capacity: 100, remaining: 5, minimum: 10 },
      diram: { used: 144463, capacity: 341760, remaining: 197297 },
      memory: parseMemorySections(table)!,
    },
    1000,
  );
  const rows = history.list(project, 'interactive');
  expect(rows[0]?.memory).toHaveLength(4);
  const html = memoryAnalyzerHtml('interactive', rows);
  expect(html).toContain('Below minimum reserve');
  expect(html).toContain('Linker allocation');
  expect(html).toContain('not runtime free heap');
  expect(html).toContain('719,914 B');
  expect(html).not.toContain('private/fixture');
  expect(memoryAnalyzerHtml('smoke', [])).toContain('No recorded build');
});

it('rejects conflicting DIRAM evidence without discarding earlier numeric summaries', () => {
  const regions = parseMemorySections(table);
  expect(
    consistentMemorySections(regions, { used: 1, remaining: 9, capacity: 10 }),
  ).toBeUndefined();
  expect(consistentMemorySections(regions, undefined)).toEqual(regions);
});
