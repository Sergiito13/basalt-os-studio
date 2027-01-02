export const buildTaskType = 'basaltStudioBuild';

export const firmwareProfiles = [
  'interactive',
  'smoke',
  'diagnostics',
] as const;
export type FirmwareProfile = (typeof firmwareProfiles)[number];
export type BuildOperation = 'hostBuild' | 'hostTests' | FirmwareProfile;

export function isFirmwareProfile(value: unknown): value is FirmwareProfile {
  return (
    value === 'interactive' || value === 'smoke' || value === 'diagnostics'
  );
}

export function operationLabel(operation: BuildOperation): string {
  if (operation === 'hostBuild') return 'Build host targets';
  if (operation === 'hostTests') return 'Run host tests';
  return 'Configure/build ADV (' + operation + ')';
}

export type FirmwareMetrics = {
  image: number;
  capacity: number;
  remaining: number;
  minimum: number;
};
export type DiramMetrics = {
  used: number;
  capacity: number;
  remaining: number;
};
export type MemoryRegion = {
  name: string;
  used: number;
  capacity?: number;
  remaining?: number;
  sections: { name: string; bytes: number }[];
};
export type TestMetrics = {
  tests: number;
  failed: number;
  skipped: number;
  disabled: number;
};
export type ConfigValues = Readonly<Partial<Record<string, string>>>;
export type BuildRecord = {
  project: string;
  name: string;
  operation: BuildOperation;
  status: BuildStatus;
  archive?: 'saved' | 'full' | 'invalid' | 'unavailable';
  observedAt?: number;
  exitCode?: number;
  reason?: string;
  firmware?: FirmwareMetrics;
  diram?: DiramMetrics;
  memory?: MemoryRegion[];
  tests?: TestMetrics;
  config?: ConfigValues;
};
export type BuildStatus =
  'running' | 'passed' | 'failed' | 'cancelled' | 'unavailable';

export function recordOf(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}
