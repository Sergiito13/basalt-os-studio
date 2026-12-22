import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

export type SimulatorOperation =
  'configure' | 'build' | 'launch' | 'buildBridge';
export type SimulatorPlan =
  | {
      kind: 'ready';
      command: string;
      args: string[];
      cwd: string;
      label: string;
    }
  | { kind: 'missing' | 'unavailable' | 'unsupported' };

function target(platform: string): string | undefined {
  if (platform === 'win32') return 'basalt_preview';
  if (platform === 'linux' || platform === 'darwin') return 'basalt_simulator';
  return undefined;
}

function within(root: string, candidate: string): boolean {
  const part = relative(root, candidate);
  return (
    part !== '' &&
    !isAbsolute(part) &&
    part !== '..' &&
    !part.startsWith('..' + sep)
  );
}

async function simulatorDirectory(root: string): Promise<string | undefined> {
  let candidate = root;
  for (const component of ['build', 'desktop-debug', 'simulator']) {
    candidate = join(candidate, component);
    const entry = await lstat(candidate);
    if (!entry.isDirectory() || entry.isSymbolicLink()) return undefined;
  }
  return candidate;
}
async function resolveRegularExecutable(
  root: string,
  candidate: string,
  windows: boolean,
): Promise<string | undefined> {
  const entry = await lstat(candidate);
  if (!entry.isFile() || entry.isSymbolicLink()) return undefined;
  if (!windows && (entry.mode & 0o111) === 0) return undefined;
  const resolved = await realpath(candidate);
  return within(root, resolved) ? resolved : undefined;
}
/** Fixed desktop-debug output, never discover executables or configured shell commands. */
async function executable(
  root: string,
  platform: string,
  name: string,
): Promise<SimulatorPlan> {
  const filename = platform === 'win32' ? name + '.exe' : name;
  try {
    const directory = await simulatorDirectory(root);
    if (!directory) return { kind: 'unavailable' };
    const resolved = await resolveRegularExecutable(
      root,
      join(directory, filename),
      platform === 'win32',
    );
    if (!resolved) return { kind: 'unavailable' };
    return {
      kind: 'ready',
      command: resolved,
      args: [],
      cwd: root,
      label:
        name === 'basalt_studio_bridge'
          ? 'Embedded simulator bridge'
          : platform === 'win32'
            ? 'Open Windows preview'
            : 'Run console simulator',
    };
  } catch (error) {
    return {
      kind:
        error instanceof Error && 'code' in error && error.code === 'ENOENT'
          ? 'missing'
          : 'unavailable',
    };
  }
}

function bridgeOperation(
  operation: SimulatorOperation | 'launchBridge',
): boolean {
  return operation === 'launchBridge' || operation === 'buildBridge';
}
function launchOperation(
  operation: SimulatorOperation | 'launchBridge',
): boolean {
  return operation === 'launch' || operation === 'launchBridge';
}

/** Inputs are a local, explicitly chosen project and an enumerated operation. */
export async function planSimulator(
  root: string,
  platform: string,
  operation: SimulatorOperation | 'launchBridge',
): Promise<SimulatorPlan> {
  const native = target(platform);
  if (!native) return { kind: 'unsupported' };
  const name = bridgeOperation(operation) ? 'basalt_studio_bridge' : native;
  if (!isAbsolute(root)) return { kind: 'unavailable' };
  try {
    const entry = await lstat(root);
    if (!entry.isDirectory() || entry.isSymbolicLink())
      return { kind: 'unavailable' };
    const cwd = await realpath(root);
    if (launchOperation(operation))
      return await executable(cwd, platform, name);
    if (operation === 'configure')
      return {
        kind: 'ready',
        command: 'cmake',
        args: ['--preset', 'desktop-debug'],
        cwd,
        label: 'Configure desktop simulator',
      };
    return {
      kind: 'ready',
      command: 'cmake',
      args: ['--build', '--preset', 'desktop-debug', '--target', name],
      cwd,
      label:
        operation === 'buildBridge'
          ? 'Build embedded simulator'
          : 'Build desktop simulator',
    };
  } catch {
    return { kind: 'unavailable' };
  }
}
