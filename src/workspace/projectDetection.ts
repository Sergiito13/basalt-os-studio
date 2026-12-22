export type MarkerName = 'CMakeLists.txt' | 'CMakePresets.json';

export type MarkerRead =
  | { kind: 'text'; text: string }
  | { kind: 'missing' }
  | { kind: 'unavailable' };

export type MarkerReader = (name: MarkerName) => Promise<MarkerRead>;
export type ProjectStatus =
  'recognized' | 'notBasalt' | 'unavailable' | 'unsupported';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function hasDesktopPreset(text: string): boolean {
  const value: unknown = JSON.parse(text);
  if (!isRecord(value) || !Array.isArray(value.configurePresets)) return false;
  const presets: unknown[] = value.configurePresets;
  return presets.some(
    (preset) => isRecord(preset) && preset.name === 'desktop-debug',
  );
}

/** Recognize current repository markers, not capabilities or executable code. */
export async function detectProject(
  read: MarkerReader,
): Promise<ProjectStatus> {
  const cmake = await read('CMakeLists.txt');
  if (cmake.kind === 'unavailable') return 'unavailable';
  if (
    cmake.kind === 'missing' ||
    !/^\s*project\s*\(\s*BasaltOS(?:\s|\))/im.test(cmake.text)
  ) {
    return 'notBasalt';
  }
  const presets = await read('CMakePresets.json');
  if (presets.kind === 'unavailable') return 'unavailable';
  if (presets.kind === 'missing') return 'notBasalt';
  try {
    return hasDesktopPreset(presets.text) ? 'recognized' : 'notBasalt';
  } catch {
    return 'unavailable';
  }
}
