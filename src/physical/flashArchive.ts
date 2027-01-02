import { randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { readLocalBytes, sha256 } from '../setup/artifact';
import {
  backupValid,
  type FlashBackup,
  type FlashBoard,
  flashBytes,
  type FlashEvent,
  validBoard,
} from './flashWorkflow';

function absent(e: unknown): boolean {
  return e instanceof Error && 'code' in e && e.code === 'ENOENT';
}
async function directory(
  parent: string,
  name: string,
  create = false,
): Promise<string> {
  const path = join(parent, name);
  if (create) await mkdir(path, { mode: 0o700 });
  const stat = await lstat(path),
    actual = await realpath(path);
  if (
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    relative(parent, actual) !== name
  )
    throw new Error('Unsafe storage directory');
  return actual;
}
async function durable(path: string, data: Buffer | string) {
  const handle = await open(path, 'wx', 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
}
function factoryName(b: FlashBoard) {
  if (!validBoard(b)) throw new Error('Invalid board');
  return 'factory-' + b.mac.replaceAll(':', '');
}
function isEventObject(e: unknown): e is object {
  return !!e && typeof e === 'object' && !Array.isArray(e);
}
function eventValid(e: unknown): e is FlashEvent {
  if (!isEventObject(e)) return false;
  const row = e as FlashEvent;
  return (
    [
      'identity',
      'backup',
      'approval',
      'write',
      'readback',
      'result',
      'boot',
    ].includes(row.step) &&
    ['passed', 'blocked', 'cancelled', 'uncertain'].includes(row.result) &&
    (!row.board || validBoard(row.board)) &&
    (!row.commit || /^[a-f0-9]{40}$/.test(row.commit)) &&
    (!row.sha256 || /^[a-f0-9]{64}$/.test(row.sha256))
  );
}
/** Backup contains entire flash (including possible private NVS); local only, never exported. */
export class LocalFlashArchive {
  constructor(private readonly storage: string) {}
  private async root(create: boolean) {
    if (create) await mkdir(this.storage, { mode: 0o700, recursive: true });
    const stat = await lstat(this.storage);
    if (!stat.isDirectory() || stat.isSymbolicLink())
      throw new Error('Unsafe archive root');
    const parent = await realpath(this.storage);
    try {
      return await directory(parent, 'flash-v1');
    } catch (e) {
      if (!create || !absent(e)) throw e;
      return directory(parent, 'flash-v1', true);
    }
  }
  async load(board: FlashBoard): Promise<FlashBackup | undefined> {
    let folder: string;
    try {
      folder = await directory(await this.root(false), factoryName(board));
    } catch (e) {
      if (absent(e)) return;
      throw e;
    }
    const manifest = await readLocalBytes(join(folder, 'backup.json'), 4096),
      bytes = await readLocalBytes(join(folder, 'factory.bin'), flashBytes);
    if (!manifest || !bytes) throw new Error('Backup incomplete');
    const data: unknown = JSON.parse(manifest.toString('utf8'));
    if (!data || typeof data !== 'object') throw new Error('Backup invalid');
    const row = data as Omit<FlashBackup, 'bytes'>;
    const candidate = { board: row.board, bytes, sha256: row.sha256 };
    if (!row.board || !backupValid(candidate, board))
      throw new Error('Backup invalid');
    return candidate;
  }
  async save(backup: FlashBackup): Promise<boolean> {
    try {
      if (!backupValid(backup, backup.board)) return false;
      const folder = await directory(
        await this.root(true),
        factoryName(backup.board),
        true,
      );
      await durable(join(folder, 'factory.bin'), backup.bytes);
      await durable(
        join(folder, 'backup.json'),
        JSON.stringify({
          board: backup.board,
          sha256: backup.sha256,
          time: Date.now(),
        }),
      );
      return true;
    } catch {
      return false;
    }
  }
  async journal() {
    const root = await this.root(true);
    const name =
      String(Date.now()).padStart(13, '0') + '-' + randomUUID() + '.jsonl';
    const handle = await open(join(root, name), 'wx', 0o600);
    let count = 0;
    return {
      record: async (event: FlashEvent) => {
        if (!eventValid(event) || ++count > 40)
          throw new Error('Invalid flash event');
        const { step, result, board, commit, sha256: hash } = event;
        await handle.writeFile(
          JSON.stringify({
            step,
            result,
            ...(board ? { board } : {}),
            ...(commit ? { commit } : {}),
            ...(hash ? { sha256: hash } : {}),
            time: Date.now(),
          }) + '\n',
        );
        await handle.sync();
      },
      saveBoot: async (text: string) => {
        if (!text || text.length > 65536)
          throw new Error('Invalid boot capture');
        const path = join(root, name + '.boot.txt');
        await durable(path, text);
        return sha256(Buffer.from(text));
      },
      close: () => handle.close(),
    };
  }
  async latest(): Promise<FlashEvent[]> {
    try {
      const root = await this.root(false);
      const files = (await readdir(root))
        .filter((name) => /^\d{13}-[a-f0-9-]{36}\.jsonl$/.test(name))
        .sort()
        .reverse();
      const name = files[0];
      if (!name) return [];
      const bytes = await readLocalBytes(join(root, name), 32768);
      if (!bytes) return [];
      const rows: unknown[] = bytes
        .toString('utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line) as unknown);
      if (rows.length > 40 || !rows.every(eventValid)) return [];
      return rows;
    } catch {
      return [];
    }
  }
}
