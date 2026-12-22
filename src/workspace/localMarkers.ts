import { lstat, open } from 'node:fs/promises';
import { join } from 'node:path';

import type { MarkerName, MarkerRead } from './projectDetection';

export const markerLimit = 64 * 1024;

function isMissing(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

/** Read only bounded, fixed-name regular files in an explicitly opened local root. */
export async function readLocalMarker(
  root: string,
  marker: MarkerName,
): Promise<MarkerRead> {
  const path = join(root, marker);
  try {
    const initial = await lstat(path);
    if (!initial.isFile() || initial.size > markerLimit)
      return { kind: 'unavailable' };
    const handle = await open(path, 'r');
    try {
      const current = await handle.stat();
      if (!current.isFile() || current.size > markerLimit)
        return { kind: 'unavailable' };
      const buffer = Buffer.alloc(markerLimit + 1);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      if (bytesRead > markerLimit || bytesRead !== current.size)
        return { kind: 'unavailable' };
      return {
        kind: 'text',
        text: new TextDecoder('utf-8', { fatal: true }).decode(
          buffer.subarray(0, bytesRead),
        ),
      };
    } finally {
      await handle.close();
    }
  } catch (error) {
    return { kind: isMissing(error) ? 'missing' : 'unavailable' };
  }
}
