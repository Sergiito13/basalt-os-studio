import { expect, it } from 'vitest';

import { checkoutKey } from '../src/build/firmwareHistory';
import {
  createDiagnosticReport,
  type ReportInput,
  reportText,
} from '../src/core/diagnosticReport';
import { PhysicalRun } from '../src/physical/checklist';

const project = 'file:///private/SECRET';
const time = Date.UTC(2026, 11, 30, 18);
const base: ReportInput = {
  project,
  profile: 'diagnostics',
  generatedAt: time,
  selected: ['firmware', 'build', 'simulation', 'physical'],
};

it('separates unavailable and omitted evidence without a global verdict', () => {
  const report = createDiagnosticReport(base);
  expect(report.sections).toHaveLength(4);
  expect(reportText(report)).toContain('N/D');
  expect(reportText(report)).not.toContain('SECRET');
  expect(reportText(report)).not.toContain('Physical pass (manual)');
  const limited = createDiagnosticReport({ ...base, selected: ['build'] });
  expect(limited.sections.map((s) => s.id)).toEqual(['build']);
  expect(reportText(limited)).toContain(
    'Not selected: Firmware, Simulator, Physical checklist, Flash journal (contains device MAC)',
  );
});

it('records exact archive integrity and distinguishes history, simulated faults, and manual observations', () => {
  const physical = new PhysicalRun('diagnostics');
  physical.record('boot', 'physical-pass');
  physical.record('display', 'simulated');
  const report = createDiagnosticReport({
    ...base,
    firmware: {
      entry: {
        id: 'private-id',
        checkout: checkoutKey(project),
        profile: 'diagnostics',
        time,
        status: 'passed',
        version: 'v1',
        bytes: 42,
        sha256: 'a'.repeat(64),
        source: 'dirty-or-changed',
        commit: 'b'.repeat(40),
      },
      state: 'verified',
      checkedAt: time,
    },
    records: [
      {
        project,
        name: 'SECRET',
        operation: 'hostTests',
        status: 'passed',
        observedAt: time,
        reason: 'PRIVATE PATH',
        tests: { tests: 10, failed: 0, skipped: 1, disabled: 0 },
      },
      {
        project: 'file:///other',
        name: 'OTHER',
        operation: 'hostTests',
        status: 'failed',
      },
    ],
    history: [
      {
        checkout: checkoutKey(project),
        profile: 'diagnostics',
        status: 'failed',
        time,
      },
    ],
    simulation: {
      capturedAt: time,
      mode: 'hardware',
      diagnostic: {
        bootStep: 0,
        faults: 2,
        degraded: 1,
        overwritten: 0,
        events: [],
      },
    },
    physical: { capturedAt: time, snapshot: physical.snapshot() },
  });
  const text = reportText(report);
  expect(text).toContain('Verified');
  expect(text).toContain('a'.repeat(64));
  expect(text).toContain('b'.repeat(40));
  expect(text).toContain('dirty/changed');
  expect(text).toContain('Physical pass (manual)');
  expect(text).toContain('Simulation only');
  expect(text).toContain('Faults: 2');
  expect(text).toContain('Tests: 10');
  expect(text).toContain('failed');
  for (const secret of [
    'private-id',
    checkoutKey(project),
    'SECRET',
    'PRIVATE PATH',
    'OTHER',
    'file:///',
  ])
    expect(text).not.toContain(secret);
});

it('does not present an invalid binary as verified or cross-link mismatched profile identities', () => {
  const entry = {
    id: 'private-id',
    checkout: checkoutKey(project),
    profile: 'diagnostics' as const,
    time,
    status: 'passed' as const,
    version: 'v1',
    bytes: 42,
    sha256: 'a'.repeat(64),
    source: 'unavailable' as const,
  };
  const invalid = reportText(
    createDiagnosticReport({
      ...base,
      firmware: { entry, state: 'invalid', checkedAt: time },
    }),
  );
  expect(invalid).toContain('Invalid or unavailable');
  expect(invalid).not.toContain('Verified at');
  const mismatch = reportText(
    createDiagnosticReport({
      ...base,
      firmware: {
        entry: { ...entry, profile: 'smoke' },
        state: 'verified',
        checkedAt: time,
      },
      physical: {
        capturedAt: time,
        snapshot: new PhysicalRun('interactive').snapshot(),
      },
    }),
  );
  expect(mismatch).not.toContain('a'.repeat(64));
  expect(mismatch).not.toContain('Pending: 15');
});

it('includes private board identity only when flash journal is explicitly selected', () => {
  const flash = [
    {
      time,
      step: 'identity',
      result: 'passed',
      board: {
        chip: 'esp32s3',
        port: 'COM7',
        mac: '12:34:56:78:90:ab',
        flashBytes: 8388608,
      },
    },
  ] as const;
  const omitted = reportText(createDiagnosticReport({ ...base, flash }));
  expect(omitted).not.toContain('12:34:56:78:90:ab');
  const included = reportText(
    createDiagnosticReport({ ...base, selected: ['flash'], flash }),
  );
  expect(included).toContain('12:34:56:78:90:ab');
  expect(included).toContain('No automatic hardware certification');
  expect(included).not.toContain('SECRET');
});
