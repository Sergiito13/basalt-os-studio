import { constants } from 'node:fs';
import { access, realpath, stat } from 'node:fs/promises';
import { isAbsolute, join, relative, sep } from 'node:path';

import {
  idfImage,
  imageId,
  inspectCachedImage,
  localDockerHost,
} from '../build/buildPlan';

export type ToolState = 'present' | 'missing' | 'unavailable' | 'unsupported';
export interface ToolCheck {
  name: string;
  state: ToolState;
  detail: string;
}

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
    return inside(root, resolved) ? undefined : resolved;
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

function presence(name: string, path: string | undefined): ToolCheck {
  return {
    name,
    state: path ? 'present' : 'missing',
    detail: path
      ? 'Found on local PATH; not executed or version-tested.'
      : 'Not found on local PATH. Configure the local toolchain.',
  };
}

async function dockerCheck(
  platform: string,
  docker: string | undefined,
  inspect: typeof inspectCachedImage,
): Promise<ToolCheck> {
  const host = localDockerHost(platform);
  if (!host)
    return {
      name: 'ESP-IDF',
      state: 'unsupported',
      detail: 'No supported local Docker endpoint.',
    };
  if (!docker)
    return {
      name: 'ESP-IDF',
      state: 'missing',
      detail: 'Docker CLI missing; no engine or image query attempted.',
    };
  const id = imageId((await inspect(host, docker)) ?? '');
  return id
    ? {
        name: 'ESP-IDF',
        state: 'present',
        detail:
          idfImage + ' cached locally (' + id + '). Runtime/build not tested.',
      }
    : {
        name: 'ESP-IDF',
        state: 'unavailable',
        detail:
          'Local Docker engine or cached ' +
          idfImage +
          ' unavailable. No start, pull or build attempted.',
      };
}

export async function inspectTools(
  platform: string,
  path: string,
  root: string,
  inspect = inspectCachedImage,
): Promise<ToolCheck[]> {
  const locate = (name: string) => findTool(name, platform, path, root);
  const [cmake, ninja, clang, gcc, msvc, docker] = await Promise.all(
    ['cmake', 'ninja', 'clang++', 'g++', 'cl', 'docker'].map(locate),
  );
  return [
    presence('CMake', cmake),
    presence('Ninja', ninja),
    presence('C++ compiler (clang++ / g++ / cl)', clang ?? gcc ?? msvc),
    presence('Docker CLI', docker),
    await dockerCheck(platform, docker, inspect),
  ];
}
