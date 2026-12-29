import { expect, it } from 'vitest';

import {
  analyze,
  classifyLine,
  demoSerial,
  exportSerial,
  parseQuery,
  serialLineLimit,
  serialRowLimit,
  serialTailLimit,
} from '../src/serial/serialAnalyzer';

it('classifies only explicitly anchored severities and boot markers', () => {
  expect(
    [
      'ESP-ROM: release',
      'rst:0x1',
      'I (12) boot: start',
      'I (1) bootloader: start',
    ].map(classifyLine),
  ).toEqual(['boot', 'boot', 'boot', 'boot']);
  expect(
    ['E (123) driver: failure', '[ERROR] failed', 'ERROR: failure'].map(
      classifyLine,
    ),
  ).toEqual(['error', 'error', 'error']);
  expect(
    [
      'W (9) boot: warning',
      '[WARN] low',
      '[WARNING] low',
      'WARN: X',
      'WARNING: x',
    ].map(classifyLine),
  ).toEqual(['warning', 'warning', 'warning', 'warning', 'warning']);
  expect(
    [
      'I (4) tag: hello',
      'I (1) Basalt SD smoke: Metadata check OK',
      '[INFO] hi',
      'INFO: x',
    ].map(classifyLine),
  ).toEqual(['info', 'info', 'info', 'info']);
  expect(
    [
      'No error detected',
      'text [ERROR] x',
      'error: lowercase untyped',
      'E (x) tag: y',
      'E (1) tagx',
      '[ERROR]suffix',
      ' <script>',
      'normal boot okay',
    ].map(classifyLine),
  ).toEqual(Array(8).fill('other'));
});

it('preserves literal lines and handles CR/LF boundaries, incomplete and truncated heads without false severity', () => {
  const text =
    'ERROR: cut head\r\n[WARN] real\rINFO: literal\nE (3) pending: no newline';
  const data = analyze({ text, truncated: true }, 'live', 'Disconnected');
  expect(data.rows.map((row) => row.category)).toEqual([
    'partial',
    'warning',
    'info',
    'partial',
  ]);
  expect(data.rows.map((row) => row.text)).toEqual([
    'ERROR: cut head',
    '[WARN] real',
    'INFO: literal',
    'E (3) pending: no newline',
  ]);
  expect(data.counts.error).toBe(0);
  expect(data.omitted).toBe(true);
});

it('bounds giant input, retained rows, long lines and uses literal non-regex search', () => {
  const giant = 'x'.repeat(serialTailLimit + 500) + '\n[ERROR] end\n';
  const data = analyze(
    { text: giant, truncated: false },
    'live',
    'Disconnected',
  );
  expect(data.omitted).toBe(true);
  expect(data.rows[0]).toMatchObject({
    category: 'partial',
    shortened: true,
    text: 'x'.repeat(serialLineLimit),
  });
  expect(data.counts.error).toBe(1);
  const rows = analyze(
    {
      text:
        Array.from({ length: serialRowLimit + 20 }, () => 'INFO: hi').join(
          '\n',
        ) + '\n',
      truncated: false,
    },
    'demo',
    'Synthetic',
  );
  expect(rows.retained).toBe(serialRowLimit);
  expect(rows.omitted).toBe(true);
  const literal = analyze(
    { text: 'INFO: [A-Z]*\nINFO: text\n', truncated: false },
    'demo',
    'Synthetic',
    { filter: 'info', search: '[a-z]*' },
  );
  expect(literal.rows).toHaveLength(1);
  expect(literal.rows[0]?.text).toBe('INFO: [A-Z]*');
  expect(literal.counts.info).toBe(2);
});

it('validates bounded filters and exports only visible lines; labels the synthetic source', () => {
  expect(parseQuery({ filter: 'error', search: 'ERROR' })).toEqual({
    filter: 'error',
    search: 'ERROR',
  });
  for (const value of [
    null,
    [],
    { filter: 'script', search: 'x' },
    { filter: 'all', search: 2 },
    { filter: 'all', search: 'a'.repeat(129) },
    { filter: 'all', search: 'a\n' },
  ])
    expect(parseQuery(value)).toBeUndefined();
  const data = analyze(demoSerial, 'demo', 'Synthetic', {
    filter: 'error',
    search: 'keyboard',
  });
  expect(data.rows).toHaveLength(1);
  expect(data.retained).toBeGreaterThan(1);
  const output = exportSerial(data);
  expect(output).toContain('SYNTHETIC DEMO (no port)');
  expect(output).toContain('E (51) keyboard: synthetic read failure');
  expect(output).not.toContain('No error detected');
  expect(output).not.toContain('[ERROR] demonstration error');
});

it('recognizes actual multiword Basalt ESP-IDF tags and bounded stripped-color prefixes without inventing info for debug/verbose', () => {
  expect(
    classifyLine(
      'W (37) Basalt ADV: Access storage unavailable; locked (no erase)',
    ),
  ).toBe('warning');
  expect(classifyLine('[0;33mW (42) Basalt LCD: RDDID inconclusive')).toBe(
    'warning',
  );
  expect(classifyLine('I (3) Basalt SD smoke: Metadata check failed')).toBe(
    'info',
  );
  expect(classifyLine('D (3) Basalt ADV: no error')).toBe('other');
  expect(classifyLine('V (3) Basalt ADV: trace')).toBe('other');
  expect(classifyLine('[x]W (42) Basalt LCD: arbitrary label')).toBe('other');
});
