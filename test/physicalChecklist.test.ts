import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it } from 'vitest';

import {
  definitions,
  exportText,
  labAction,
  observations,
  PhysicalRun,
} from '../src/physical/checklist';
import { savePhysicalReport } from '../src/physical/exportReport';

it('keeps all checks pending until explicit choices and separates manual, simulation and unavailable results', () => {
  const run = new PhysicalRun('interactive');
  expect(run.snapshot().counts).toEqual({
    pending: definitions.length,
    'physical-pass': 0,
    'physical-fail': 0,
    simulated: 0,
    unavailable: 0,
  });
  for (const [check, observation] of [
    ['display', 'physical-pass'],
    ['keyboard', 'physical-fail-1'],
    ['battery', 'simulated'],
    ['storage', 'no-board'],
  ] as const) {
    const action = labAction({ type: 'record', check, observation });
    expect(action?.type).toBe('record');
    if (action?.type === 'record')
      expect(run.record(action.check, action.observation)).toBe(true);
  }
  expect(run.snapshot().counts).toEqual({
    pending: definitions.length - 4,
    'physical-pass': 1,
    'physical-fail': 1,
    simulated: 1,
    unavailable: 1,
  });
  expect(run.snapshot().rows.find((row) => row.check === 'display')?.note).toBe(
    'All displayed test colors and legibility observed.',
  );
  expect(run.record('keyboard', 'pending')).toBe(true);
  expect(run.record('keyboard', 'invalid')).toBe(false);
  expect(run.snapshot().counts['physical-fail']).toBe(0);
  run.reset();
  expect(run.snapshot().counts.pending).toBe(definitions.length);
  expect(run.snapshot().counts['physical-pass']).toBe(0);
});

it('rejects unexpected webview fields, invented results, arbitrary notes and invalid checks', () => {
  for (const input of [
    null,
    undefined,
    [],
    'record',
    { type: 'other' },
    { type: 'reset', path: 'C:/private' },
    { type: 'record', check: 'unknown', observation: 'physical-pass' },
    { type: 'record', check: 'display', observation: '<script>' },
    {
      type: 'record',
      check: 'display',
      observation: 'physical-pass',
      note: 'PRIVATE_TOKEN',
    },
    { type: 'record', check: 'display', observation: 'physical-fail-99' },
    { type: 'export', destination: 'https://example.test' },
    { type: 'record', check: '__proto__', observation: 'physical-pass' },
  ])
    expect(labAction(input)).toBeUndefined();
  expect(labAction({ type: 'ready' })).toEqual({ type: 'ready' });
  expect(labAction({ type: 'export' })).toEqual({ type: 'export' });
  expect(labAction({ type: 'reset' })).toEqual({ type: 'reset' });
  for (const check of definitions)
    expect(observations(check).map((o) => o.status)).toContain('physical-pass');
});

it('exports only controlled operator evidence and historical nonphysical measurements', () => {
  const run = new PhysicalRun('smoke', {
    checkout: 'private-checkout-identifier',
    profile: 'smoke',
    status: 'passed',
    time: 1,
    firmware: { image: 100, capacity: 200, remaining: 100, minimum: 32 },
  });
  run.record('audio', 'no-driver');
  run.record('display', 'simulated');
  const report = exportText(run);
  expect(report).toContain('Physical pass (manual): 0');
  expect(report).toContain('Simulation only: 1');
  expect(report).toContain('Unavailable: 1');
  expect(report).toContain('Past build: passed');
  expect(report).toContain('Flash reserve 100 B (minimum 32 B)');
  expect(report).toContain('Selected firmware profile: smoke');
  expect(report).not.toContain('private-checkout-identifier');
  expect(report).not.toContain('C:/');
  expect(exportText(new PhysicalRun('diagnostics'))).toContain(
    'No completed build attempt',
  );
  expect(
    exportText(
      new PhysicalRun('interactive', {
        checkout: 'x',
        profile: 'interactive',
        status: 'failed',
        time: 2,
      }),
    ),
  ).toContain('Flash reserve N/D');
});

it('writes only a new local text file explicitly selected, not devices, remote paths or existing files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-physical-export-'));
  const text = exportText(new PhysicalRun('interactive'));
  try {
    const path = join(root, 'report.txt');
    expect(await savePhysicalReport(path, text, () => false)).toBe(false);
    expect(await savePhysicalReport(path, text, () => true)).toBe(true);
    expect(await readFile(path, 'utf8')).toBe(text);
    await expect(
      savePhysicalReport(path, 'overwrite', () => true),
    ).rejects.toThrow();
    expect(await readFile(path, 'utf8')).toBe(text);
    const existing = join(root, 'keep.txt');
    await writeFile(existing, 'untouched');
    await expect(
      savePhysicalReport(existing, text, () => true),
    ).rejects.toThrow();
    for (const file of [
      'COM1.txt',
      'NUL.txt',
      'LPT2.txt',
      'COM¹.txt',
      'report.exe',
      'report:stream.txt',
    ])
      expect(await savePhysicalReport(join(root, file), text, () => true)).toBe(
        false,
      );
    expect(await savePhysicalReport('relative.txt', text, () => true)).toBe(
      false,
    );
    expect(
      await savePhysicalReport('//server/share/test.txt', text, () => true),
    ).toBe(false);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

it('binds only a manual candidate association and clears pre-existing observations', () => {
  const run = new PhysicalRun('interactive');
  expect(run.record('wifi-scan', 'physical-pass')).toBe(true);
  const candidate = {
    commit: 'a'.repeat(40),
    sha256: 'b'.repeat(64),
    indexDigest: 'sha256:' + 'c'.repeat(64),
    source: 'ci-declared',
  } as const;
  run.bind(candidate);
  expect(run.snapshot().counts.pending).toBe(15);
  expect(run.snapshot().candidate).toEqual(candidate);
  expect(exportText(run)).toContain('not proof of installed image');
  expect(
    labAction({ type: 'linkCandidate', commit: 'arbitrary' }),
  ).toBeUndefined();
  expect(labAction({ type: 'linkCandidate' })).toEqual({
    type: 'linkCandidate',
  });
});
