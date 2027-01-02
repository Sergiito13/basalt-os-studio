import type { FirmwareEntry } from '../build/firmwareArchive';
import {
  checkoutKey,
  type HistoryEntry,
  validDiram,
  validFirmware,
} from '../build/firmwareHistory';
import {
  bindingEvidence,
  definitions,
  type LabSnapshot,
  observations,
  statusLabels,
} from '../physical/checklist';
import type { FlashEvent } from '../physical/flashWorkflow';
import type { BridgeMode } from '../simulator/bridgeSession';
import type { DiagnosticSnapshot } from '../simulator/diagnostics';
import {
  type BuildRecord,
  type FirmwareProfile,
  operationLabel,
} from './buildTypes';

export const evidenceLabels = {
  firmware: 'Firmware',
  build: 'Build and host tests',
  simulation: 'Simulator',
  physical: 'Physical checklist',
  flash: 'Flash journal (contains device MAC)',
} as const;
export type Evidence = keyof typeof evidenceLabels;
export type PhysicalEvidence = { capturedAt: number; snapshot: LabSnapshot };
export type SimulatorEvidence = {
  capturedAt: number;
  mode: BridgeMode;
  diagnostic: DiagnosticSnapshot;
};
export type FirmwareEvidence = {
  entry: FirmwareEntry;
  state: 'verified' | 'invalid';
  checkedAt: number;
};
export interface ReportInput {
  project: string;
  profile: FirmwareProfile;
  generatedAt: number;
  selected: readonly Evidence[];
  firmware?: FirmwareEvidence;
  records?: readonly BuildRecord[];
  history?: readonly HistoryEntry[];
  simulation?: SimulatorEvidence;
  physical?: PhysicalEvidence;
  flash?: readonly FlashEvent[];
}
interface Section {
  id: Evidence;
  lines: readonly string[];
}
export interface DiagnosticReport {
  generatedAt: string;
  profile: FirmwareProfile;
  sections: readonly Section[];
  omitted: readonly Evidence[];
}
const nd = 'N/D — unavailable or not observed.';
const keys: readonly Evidence[] = [
  'firmware',
  'build',
  'simulation',
  'physical',
  'flash',
];
const time = (value: number) =>
  Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000
    ? new Date(value).toISOString()
    : 'N/D';
const int = (value: number) =>
  Number.isSafeInteger(value) && value >= 0 ? String(value) : 'N/D';
const signed = (value: number) =>
  Number.isSafeInteger(value) ? String(value) : 'N/D';
const status = (value: string) =>
  ['running', 'passed', 'failed', 'cancelled', 'unavailable'].includes(value)
    ? value
    : 'N/D';
function provenance(entry: FirmwareEntry): string {
  if (entry.source === 'ci-declared')
    return 'CI-declared; verified integrity only, no CI attestation or installed image proof';
  return entry.source === 'clean-at-boundaries'
    ? 'clean at build boundaries; not proof of installed image'
    : entry.source === 'dirty-or-changed'
      ? 'dirty/changed; not exact build provenance'
      : 'N/D';
}
function firmwareSource(entry: FirmwareEntry): string[] {
  return [
    entry.status === 'candidate'
      ? 'Source: CI-declared candidate archive; integrity only.'
      : 'Source: local firmware archive, successful build metadata only.',
    `SDK index (declared): ${entry.sdk?.indexDigest ?? 'N/D'}`,
    `Candidate manifest SHA-256: ${entry.candidateManifestSha256 ?? 'N/D'}`,
  ];
}
function firmwareLines(input: ReportInput): string[] {
  const f = input.firmware;
  if (
    !f ||
    f.entry.checkout !== checkoutKey(input.project) ||
    f.entry.profile !== input.profile
  )
    return [nd];
  const entry = f.entry,
    verified = f.state === 'verified';
  return [
    ...firmwareSource(entry),
    `Archived at (UTC): ${time(entry.time)}`,
    `Integrity: ${verified ? 'Verified at' : 'Invalid or unavailable at'} ${time(f.checkedAt)} (archive bytes, not installed board).`,
    `Version: ${/^[a-zA-Z0-9._+~-]{1,31}$/.test(entry.version) ? entry.version : 'N/D'}`,
    `Bytes (recorded): ${int(entry.bytes)}`,
    `SHA-256 (recorded): ${/^[a-f0-9]{64}$/.test(entry.sha256) ? entry.sha256 : 'N/D'}`,
    `Source commit (recorded): ${entry.commit && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(entry.commit) ? entry.commit : 'N/D'}`,
    `Provenance: ${provenance(entry)}`,
    ...metrics(entry),
  ];
}
function metrics(value: Pick<BuildRecord, 'firmware' | 'diram'>): string[] {
  const fw = validFirmware(value.firmware),
    diram = validDiram(value.diram);
  return [
    ...(fw
      ? [
          `Flash partition: ${int(fw.image)} / ${int(fw.capacity)} B; reserve ${signed(fw.remaining)} B; minimum ${int(fw.minimum)} B.`,
        ]
      : []),
    ...(diram
      ? [
          `Linked DIRAM: ${int(diram.used)} / ${int(diram.capacity)} B; not runtime free heap.`,
        ]
      : []),
  ];
}
function buildLines(input: ReportInput): string[] {
  const records = (input.records ?? [])
    .filter(
      (r) =>
        r.project === input.project &&
        (r.operation === input.profile ||
          r.operation === 'hostBuild' ||
          r.operation === 'hostTests'),
    )
    .slice(0, 3);
  const history = (input.history ?? [])
    .filter(
      (r) =>
        r.checkout === checkoutKey(input.project) &&
        r.profile === input.profile,
    )
    .slice(0, 5);
  const lines = [
    'Source: local Studio build records and profile history. No CI or physical inference; records are not linked to the selected BIN.',
  ];
  for (const r of records) {
    lines.push(
      `${operationLabel(r.operation)}: ${status(r.status)} | Session result observed at (UTC): ${r.observedAt === undefined ? 'N/D' : time(r.observedAt)}.`,
    );
    if (r.tests)
      lines.push(
        `Tests: ${int(r.tests.tests)} | Failed: ${int(r.tests.failed)} | Skipped: ${int(r.tests.skipped)} | Disabled: ${int(r.tests.disabled)}`,
      );
    lines.push(...metrics(r));
  }
  if (!records.length) lines.push('Current session: ' + nd);
  for (const h of history)
    lines.push(
      `Recorded attempt: ${status(h.status)} | ${time(h.time)} UTC.`,
      ...metrics(h),
    );
  if (!history.length) lines.push('Firmware build history: ' + nd);
  return lines;
}
function simulationLines(input: ReportInput): string[] {
  const s = input.simulation;
  if (!s) return [nd];
  const d = s.diagnostic;
  const modes: readonly BridgeMode[] = [
    'diagnostics',
    'hardware',
    'energy',
    'storage',
    'storageExercise',
    'capabilities',
    'performance',
    'recoveryInterrupted',
    'recoveryCorrupt',
    'recoveryStable',
  ];
  return [
    'Source: active embedded simulator bridge; SIMULATION ONLY, never physical evidence.',
    `Frame observed at (UTC): ${time(s.capturedAt)}`,
    `Mode: ${modes.includes(s.mode) ? s.mode : 'N/D'}`,
    `Boot step: ${int(d.bootStep)} | Faults: ${int(d.faults)} | Degraded: ${int(d.degraded)}`,
    `Events in snapshot: ${int(d.events.length)} | Overwritten: ${int(d.overwritten)}`,
    'No frame pixels, raw event content, typed input or device identifiers included.',
  ];
}
function physicalLines(input: ReportInput): string[] {
  const p = input.physical;
  if (!p || p.snapshot.profile !== input.profile) return [nd];
  const counts: Record<keyof typeof statusLabels, number> = {
    pending: 0,
    'physical-pass': 0,
    'physical-fail': 0,
    simulated: 0,
    unavailable: 0,
  };
  const rows = definitions.map((check) => {
    const row = p.snapshot.rows.find((r) => r.check === check.id);
    const choice = observations(check).find(
      (candidate) => candidate.id === row?.id,
    );
    const state = choice?.status ?? 'pending';
    counts[state]++;
    return `${check.title}: ${statusLabels[state]} | ${choice?.note ?? 'Not evaluated.'}`;
  });
  return [
    'Source: operator-entered transient physical checklist; Studio has not connected to the hardware.',
    `Checklist updated at (UTC): ${time(p.capturedAt)}`,
    'No automatic relation to the selected BIN, firmware commit, host tests or simulation.',
    ...Object.entries(counts).map(
      ([state, count]) =>
        `${statusLabels[state as keyof typeof statusLabels]}: ${count}`,
    ),
    bindingEvidence(p.snapshot.candidate),
    ...rows,
  ];
}
function flashLines(input: ReportInput): string[] {
  const events = input.flash ?? [];
  if (!events.length) return [nd];
  return [
    'Local explicit flash operations; device identity and hashes are private. No automatic hardware certification.',
    ...events.map((e) => {
      const timeLabel = e.time === undefined ? 'N/D' : time(e.time);
      return [
        timeLabel,
        e.step,
        e.result,
        e.board
          ? e.board.chip + ' ' + e.board.port + ' MAC ' + e.board.mac
          : '',
        e.commit ? 'Commit ' + e.commit : '',
        e.sha256 ? 'SHA-256 ' + e.sha256 : '',
      ]
        .filter(Boolean)
        .join(' | ');
    }),
  ];
}
const collectors: Record<Evidence, (input: ReportInput) => string[]> = {
  firmware: firmwareLines,
  build: buildLines,
  simulation: simulationLines,
  physical: physicalLines,
  flash: flashLines,
};
export function createDiagnosticReport(input: ReportInput): DiagnosticReport {
  return {
    generatedAt: time(input.generatedAt),
    profile: input.profile,
    sections: keys
      .filter((key) => input.selected.includes(key))
      .map((id) => ({ id, lines: collectors[id](input) })),
    omitted: keys.filter((key) => !input.selected.includes(key)),
  };
}
export function reportText(report: DiagnosticReport): string {
  return [
    'BasaltOS Studio | Diagnostic report | format v1',
    `Collected (UTC): ${report.generatedAt}`,
    `Profile: ${report.profile}`,
    'Snapshot of independently selected local evidence. No global pass/fail, no hardware certification, no automatic linkage between evidence.',
    ...(report.omitted.length
      ? [
          `Not selected: ${report.omitted.map((key) => evidenceLabels[key]).join(', ')}`,
        ]
      : []),
    '',
    ...report.sections.flatMap((section) => [
      evidenceLabels[section.id],
      ...section.lines,
      '',
    ]),
    ...(report.sections.some((s) => s.id === 'flash')
      ? ['Flash journal includes private device MAC; review before sharing.']
      : []),
    'No private project paths/names, raw serial, PIN, secrets or telemetry included.',
    '',
  ].join('\n');
}
