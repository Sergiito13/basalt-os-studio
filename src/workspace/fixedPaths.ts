import { lstat, realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

export async function fixedPathStatus(
  root: string,
  parts: readonly string[],
): Promise<'present' | 'missing' | 'unavailable'> {
  try {
    let path = root;
    for (const [index, part] of parts.entries()) {
      path = join(path, part);
      const entry = await lstat(path);
      if (
        entry.isSymbolicLink() ||
        (index === parts.length - 1 ? !entry.isFile() : !entry.isDirectory())
      )
        return 'unavailable';
    }
    return relative(root, await realpath(path)) === join(...parts)
      ? 'present'
      : 'unavailable';
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT'
      ? 'missing'
      : 'unavailable';
  }
}
