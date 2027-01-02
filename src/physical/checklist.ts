import type { HistoryEntry } from '../build/firmwareHistory';
import type { FirmwareProfile } from '../core/buildTypes';

export const definitions = [
  {
    id: 'boot',
    title: 'Boot and lock',
    procedure:
      'After an independently authorized installation, observe startup diagnostics and normal lock/unlock. Do not record any key or PIN.',
    pass: 'Startup completed; normal lock/unlock observed.',
    fail: [
      'Startup did not complete.',
      'Expected lock/unlock behavior did not complete.',
    ],
  },
  {
    id: 'display',
    title: 'LCD and backlight',
    procedure:
      'Use the existing on-device display self-check. Observe the color screens, legibility and backlight manually.',
    pass: 'All displayed test colors and legibility observed.',
    fail: [
      'Visible missing pixels, lines or incorrect color.',
      'Display/backlight unavailable or unstable.',
    ],
  },
  {
    id: 'keyboard',
    title: 'Keyboard',
    procedure:
      'Use the on-device keyboard self-check and normal navigation. Observe the four directions and expected input without storing typed content.',
    pass: 'Direction keys and expected input observed.',
    fail: [
      'One or more direction keys did not respond.',
      'Input was repeated, missing or incorrect.',
    ],
  },
  {
    id: 'battery',
    title: 'Battery reading',
    procedure:
      'Observe the existing Monitor reading if available. A voltage or percentage display does not establish health, charging state or capacity.',
    pass: 'Battery reading appeared and was legible.',
    fail: [
      'Battery reading absent despite an available driver.',
      'Displayed reading appeared invalid or unstable.',
    ],
  },
  {
    id: 'storage',
    title: 'microSD read-only',
    procedure:
      'With an independently prepared disposable test card, observe mount status and read a non-private test file. Do not change files or eject while busy.',
    pass: 'Mount and read-only test-file access observed.',
    fail: ['Test card failed to mount.', 'Read-only test-file access failed.'],
  },
  {
    id: 'wifi',
    title: 'Wi-Fi capability',
    procedure:
      'Review the existing local capability/status display. Do not scan networks, join a network or record identifiers.',
    pass: 'Expected supported capability/status observed locally.',
    fail: [
      'Supported capability reported a failure.',
      'Expected supported status did not appear.',
    ],
  },
  {
    id: 'bluetooth',
    title: 'Bluetooth capability',
    procedure:
      'Review the existing local capability display if a driver is supported. Do not scan, pair or connect devices through this checklist.',
    pass: 'Expected supported capability/status observed locally.',
    fail: [
      'Supported capability reported a failure.',
      'Expected supported status did not appear.',
    ],
  },
  {
    id: 'audio',
    title: 'Audio capability',
    procedure:
      'Review the existing local capability display. If a reviewed local audio test exists, observe it manually at a safe volume.',
    pass: 'Expected supported capability and local audio observed.',
    fail: [
      'Supported capability reported a failure.',
      'Reviewed local audio test did not behave as expected.',
    ],
  },
  {
    id: 'wifi-scan',
    title: 'HW-011 Wi-Fi scan',
    procedure:
      'On the board, explicitly scan authorized lab networks, then cancel. Do not retain identifiers.',
    pass: 'Scan and cancellation observed.',
    fail: ['Scan or cancellation failed.'],
  },
  {
    id: 'wifi-join',
    title: 'HW-011 Wi-Fi join',
    procedure:
      'Join only an authorized test AP, verify status, disconnect; no keys or identifiers recorded.',
    pass: 'Join and disconnect observed.',
    fail: ['Join or disconnect failed.'],
  },
  {
    id: 'ble-scan',
    title: 'HW-011 BLE passive scan',
    procedure:
      'Observe authorized lab beacon, cancel scan and confirm radio released. Do not store addresses.',
    pass: 'Scan and cancellation observed.',
    fail: ['Scan or cancellation failed.'],
  },
  {
    id: 'bmi270',
    title: 'HW-011 BMI270',
    procedure:
      'Manually rotate board on each axis, observe acceleration and gyro readings, stop measurement.',
    pass: 'Axis response and measurement stop observed.',
    fail: ['Axes or measurement stop failed.'],
  },
  {
    id: 'clock',
    title: 'HW-011 Clock',
    procedure:
      'Compare clock to a known civil time, check timezone and normal lock/unlock. Do not record PIN.',
    pass: 'Time display, timezone and lock observed.',
    fail: ['Time or lock behavior failed.'],
  },
  {
    id: 'standby',
    title: 'HW-011 Safe standby',
    procedure:
      'Use safe standby, observe display off, wake with one key and verify lock. No current savings inferred.',
    pass: 'Display off, wake and lock observed.',
    fail: ['Display or wake/lock failed.'],
  },
  {
    id: 'sd-write',
    title: 'HW-011 microSD test write',
    procedure:
      'With disposable card and authorized on-device test, verify a new test file or numbered copy, read it back, preserve original, then safely unmount. No deletion, overwrite or format. Never test personal card.',
    pass: 'New file/copy, readback, original preservation and unmount observed.',
    fail: [
      'New-file write, readback, original preservation or unmount failed.',
    ],
  },
] as const;

export type CheckId = (typeof definitions)[number]['id'];
type Definition = (typeof definitions)[number];
export type PhysicalStatus =
  'pending' | 'physical-pass' | 'physical-fail' | 'simulated' | 'unavailable';
export const statusLabels: Record<PhysicalStatus, string> = {
  pending: 'Pending',
  'physical-pass': 'Physical pass (manual)',
  'physical-fail': 'Physical fail (manual)',
  simulated: 'Simulation only',
  unavailable: 'Unavailable',
};
export interface Observation {
  readonly id: string;
  readonly status: PhysicalStatus;
  readonly note: string;
}

export function observations(check: Definition): readonly Observation[] {
  return [
    { id: 'pending', status: 'pending', note: 'Not evaluated.' },
    { id: 'physical-pass', status: 'physical-pass', note: check.pass },
    ...check.fail.map((note, index): Observation => ({
      id: 'physical-fail-' + (index + 1),
      status: 'physical-fail',
      note,
    })),
    {
      id: 'simulated',
      status: 'simulated',
      note: 'Simulator observation only; no physical evidence.',
    },
    {
      id: 'no-board',
      status: 'unavailable',
      note: 'Physical board or test medium unavailable.',
    },
    {
      id: 'no-driver',
      status: 'unavailable',
      note: 'Required capability/driver unavailable or unsupported.',
    },
    {
      id: 'not-tested',
      status: 'unavailable',
      note: 'No safe or approved physical procedure available.',
    },
  ];
}
function findDefinition(id: unknown): Definition | undefined {
  return definitions.find((definition) => definition.id === id);
}

export type LabAction =
  | { type: 'ready' | 'reset' | 'export' | 'linkCandidate' }
  | { type: 'record'; check: CheckId; observation: string };

function recordAction(row: Record<string, unknown>): LabAction | undefined {
  if (
    Object.keys(row).length !== 3 ||
    row.type !== 'record' ||
    !Object.hasOwn(row, 'check') ||
    !Object.hasOwn(row, 'observation')
  )
    return undefined;
  const check = findDefinition(row.check);
  const option =
    check && observations(check).find(({ id }) => id === row.observation);
  return check && option
    ? { type: 'record', check: check.id, observation: option.id }
    : undefined;
}

/** Strict webview boundary: only fixed evidence choices, never arbitrary text. */
export function labAction(value: unknown): LabAction | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return undefined;
  const row = value as Record<string, unknown>;
  if (!Object.hasOwn(row, 'type')) return undefined;
  if (
    Object.keys(row).length === 1 &&
    (row.type === 'ready' ||
      row.type === 'reset' ||
      row.type === 'export' ||
      row.type === 'linkCandidate')
  )
    return { type: row.type };
  return recordAction(row);
}
export interface ResultRow extends Observation {
  check: CheckId;
  title: string;
}
export type CandidateBinding = {
  commit: string;
  sha256: string;
  indexDigest: string;
  source: 'ci-declared' | 'clean-at-boundaries';
};
export function bindingEvidence(binding?: CandidateBinding): string {
  return binding
    ? 'Manually declared candidate (not proof of installed image): ' +
        binding.commit +
        ' | application SHA-256 ' +
        binding.sha256 +
        ' | SDK index ' +
        binding.indexDigest +
        ' | ' +
        binding.source
    : 'Unbound: observations do not certify any candidate binary.';
}
export interface LabSnapshot {
  candidate?: CandidateBinding;
  profile: FirmwareProfile;
  rows: readonly ResultRow[];
  counts: Record<PhysicalStatus, number>;
}

export class PhysicalRun {
  private candidate?: CandidateBinding;
  bind(candidate: CandidateBinding): void {
    this.reset();
    this.candidate = { ...candidate };
  }
  private readonly results = new Map<CheckId, Observation>();
  constructor(
    readonly profile: FirmwareProfile,
    readonly latest?: HistoryEntry,
  ) {}

  record(checkId: CheckId, observation: string): boolean {
    const check = findDefinition(checkId);
    const option =
      check && observations(check).find(({ id }) => id === observation);
    if (!check || !option) return false;
    this.results.set(check.id, option);
    return true;
  }
  reset(): void {
    this.results.clear();
  }
  snapshot(): LabSnapshot {
    const counts: LabSnapshot['counts'] = {
      pending: 0,
      'physical-pass': 0,
      'physical-fail': 0,
      simulated: 0,
      unavailable: 0,
    };
    const rows = definitions.map((check): ResultRow => {
      const current = this.results.get(check.id) ?? {
        id: 'pending',
        status: 'pending',
        note: 'Not evaluated.',
      };
      counts[current.status]++;
      return { check: check.id, title: check.title, ...current };
    });
    return {
      profile: this.profile,
      rows,
      counts,
      ...(this.candidate ? { candidate: { ...this.candidate } } : {}),
    };
  }
}

/** History is build evidence only, not a physical result or source provenance. */
export function historicalEvidence(latest?: HistoryEntry): string {
  if (!latest)
    return 'No completed build attempt for the chosen profile (N/D).';
  const base =
    'Past build: ' +
    latest.status +
    ' on ' +
    new Date(latest.time).toISOString() +
    '.';
  if (!latest.firmware) return base + ' Flash reserve N/D.';
  const { remaining, minimum } = latest.firmware;
  return (
    base + ' Flash reserve ' + remaining + ' B (minimum ' + minimum + ' B).'
  );
}

export function exportText(run: PhysicalRun): string {
  const snapshot = run.snapshot();
  return [
    'BasaltOS Studio | Cardputer ADV physical validation | format v1',
    'Selected firmware profile: ' + snapshot.profile,
    'Manual operator record only. Studio did not query hardware, serial ports or firmware.',
    bindingEvidence(snapshot.candidate),
    'Build history (not linked to the board or binary): ' +
      historicalEvidence(run.latest),
    '',
    'Results (simulation and unavailable are never physical passes):',
    ...Object.entries(snapshot.counts).map(
      ([status, count]) =>
        statusLabels[status as PhysicalStatus] + ': ' + count,
    ),
    '',
    ...snapshot.rows.map(
      (row) => row.title + ' | ' + statusLabels[row.status] + ' | ' + row.note,
    ),
    '',
    'No device identifiers, private paths, typed contents, credentials or automated measurements are included.',
    '',
  ].join('\n');
}
