import { constants } from 'node:fs';
import { access, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';
function localDirectory(dir: string, root: string): boolean {
  return (
    isAbsolute(dir) &&
    !dir.startsWith('\\\\') &&
    !dir.startsWith('//') &&
    !inside(root, dir)
  );
}

async function candidateFile(
  candidate: string,
  windows: boolean,
  root: string,
): Promise<string | undefined> {
  try {
    if (!(await stat(candidate)).isFile()) return undefined;
    await access(candidate, windows ? constants.F_OK : constants.X_OK);
    const resolved = await realpath(candidate);
    return localDirectory(resolved, root) ? resolved : undefined;
  } catch {
    return undefined;
  }
}

/** Lookup only absolute local PATH entries. Never execute a workspace shell or compiler. */
export async function findTool(
  name: string,
  platform: string,
  path: string,
  root: string,
): Promise<string | undefined> {
  const windows = platform === 'win32';
  for (const dir of path.split(windows ? ';' : ':')) {
    if (!localDirectory(dir, root)) continue;
    const candidate = await candidateFile(
      join(dir, name + (windows ? '.exe' : '')),
      windows,
      root,
    );
    if (candidate) return candidate;
  }
  return undefined;
}
function inside(root: string, candidate: string): boolean {
  const part = relative(root, candidate);
  return (
    part === '' ||
    (!isAbsolute(part) && part !== '..' && !part.startsWith('..' + sep))
  );
}
