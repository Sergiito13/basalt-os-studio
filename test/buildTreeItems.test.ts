import { expect, it, vi } from 'vitest';

import { buildTreeItems } from '../src/views/buildTreeItems';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

it('shows only measured results and actual statuses', () => {
  const base = { project: 'fixture', name: 'Test' };
  const rows = buildTreeItems([
    {
      ...base,
      operation: 'interactive',
      status: 'failed',
      exitCode: 1,
      firmware: { image: 101, capacity: 100, remaining: -1, minimum: 10 },
      diram: { used: 25, capacity: 100, remaining: 75 },
    },
    {
      ...base,
      operation: 'hostTests',
      status: 'passed',
      exitCode: 0,
      tests: { tests: 3, failed: 0, skipped: 1, disabled: 0 },
    },
    {
      ...base,
      operation: 'smoke',
      status: 'unavailable',
      reason: 'Cached image unavailable',
    },
    { ...base, operation: 'diagnostics', status: 'passed', exitCode: 0 },
  ]);
  expect(rows.map((r) => r.label)).toContain('Flash reserve: -1 B');
  expect(rows.map((r) => r.label)).toContain('Linked DIRAM: 25 / 100 B');
  expect(rows.map((r) => r.label)).toContain('Linked DIRAM unavailable');
  expect(rows.find((r) => r.label === 'CTest: 3 tests')?.description).toBe(
    '0 failed, 1 skipped, 0 disabled',
  );
  expect(rows.map((r) => r.label)).toContain('Cached image unavailable');
  expect(rows.map((r) => r.label)).toContain('Measurement unavailable');
  expect(
    rows.find((r) => r.label === 'Test - Configure/build ADV (interactive)')
      ?.description,
  ).toBe('Failed (exit 1)');
});
