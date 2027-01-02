import { realpath, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, isAbsolute, join } from 'node:path';

function local(path: string): boolean {
  return isAbsolute(path) && !path.startsWith('\\\\') && !path.startsWith('//');
}

function safeName(path: string, extension: '.txt' | '.json'): boolean {
  const name = basename(path);
  const stem = name.split('.')[0]?.trimEnd() ?? '';
  return (
    extname(name).toLowerCase() === extension &&
    !/[<>:"/\\|?*]/.test(name) &&
    !/^(?:con|prn|aux|nul|conin\$|conout\$|com[1-9¹²³]|lpt[1-9¹²³])$/i.test(
      stem,
    )
  );
}

/** Explicit, caller-selected new local text file; no overwrite or remote URI. */
export async function savePhysicalReport(
  path: string,
  text: string,
  stillAllowed: () => boolean,
): Promise<boolean> {
  return saveLocalReport(path, text, stillAllowed, '.txt');
}
export async function saveLocalReport(
  path: string,
  text: string,
  stillAllowed: () => boolean,
  extension: '.txt' | '.json',
): Promise<boolean> {
  if (!local(path) || !safeName(path, extension)) return false;
  const parent = await realpath(dirname(path));
  if (!local(parent) || !stillAllowed()) return false;
  await writeFile(join(parent, basename(path)), text, {
    encoding: 'utf8',
    flag: 'wx',
  });
  return true;
}
