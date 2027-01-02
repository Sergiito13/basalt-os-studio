import { execFile } from 'node:child_process';
import {
  lstat,
  mkdtemp,
  realpath,
  rmdir,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { basename, join, relative } from 'node:path';

import { readLocalBytes, sha256 } from '../setup/artifact';
import { commandFor, identityFromOutput } from './esptoolPlan';
import {
  type FlashBoard,
  flashBytes,
  type FlashPort,
  type FlashSegment,
  sameBoard,
  segmentValid,
} from './flashWorkflow';

type Runner = (args: readonly string[], cwd: string) => Promise<string>;
type ToolInfo = { path: string; hash: string; run: Runner };
const names = [
  'bootloader.bin',
  'partition-table.bin',
  'application.bin',
  'factory.bin',
  'read.bin',
  'esptool.cfg',
] as const;
async function safeTool(path: string, project: string): Promise<string> {
  if (
    process.platform !== 'win32' ||
    !/^([a-z]:\\|[a-z]:\/)/i.test(path) ||
    basename(path).toLowerCase() !== 'esptool.exe'
  )
    throw new Error('Choose installed local esptool.exe');
  const stat = await lstat(path),
    actual = await realpath(path),
    workspace = await realpath(project);
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    actual.toLowerCase() !== path.toLowerCase() ||
    actual.toLowerCase().startsWith(workspace.toLowerCase() + '\\')
  )
    throw new Error('Untrusted executable path');
  return actual;
}
async function temporary<T>(
  root: string,
  action: (dir: string) => Promise<T>,
): Promise<T> {
  const parent = await realpath(root),
    dir = await mkdtemp(join(parent, 'flash-stage-'));
  try {
    return await action(dir);
  } finally {
    if (relative(parent, await realpath(dir)).startsWith('flash-stage-')) {
      for (const name of names) {
        try {
          await unlink(join(dir, name));
        } catch {
          /* Only known staging files. */
        }
      }
      await rmdir(dir).catch(() => undefined);
    }
  }
}
/** Explicitly selected executable, stable bytes, fixed argument arrays, no shell. */
export async function selectEsptool(
  path: string,
  project: string,
  root: string,
): Promise<ToolInfo> {
  const actual = await safeTool(path, project);
  const bytes = await readLocalBytes(actual, 64 * 1024 * 1024);
  if (!bytes) throw new Error('Tool unavailable');
  const hash = sha256(bytes);
  const run: Runner = async (args, cwd) => {
    const current = await readLocalBytes(
      await safeTool(actual, project),
      64 * 1024 * 1024,
    );
    if (!current || sha256(current) !== hash) throw new Error('Tool changed');
    const config = join(cwd, 'esptool.cfg');
    await writeFile(
      config,
      '[esptool]\nconnect_attempts = 3\nopen_port_attempts = 1\n',
      { flag: 'wx', mode: 0o600 },
    );
    const env = Object.fromEntries(
      Object.entries(process.env).filter(
        ([key]) =>
          !/^(ESPTOOL_|PYTHONPATH$|PYTHONHOME$|PYTHONSTARTUP$)/i.test(key),
      ),
    );
    try {
      return await new Promise<string>((resolve, reject) => {
        execFile(
          actual,
          [...args],
          {
            cwd,
            shell: false,
            windowsHide: true,
            timeout: 600000,
            maxBuffer: 2 * 1024 * 1024,
            env: { ...env, NO_COLOR: '1', ESPTOOL_CFGFILE: config },
          },
          (error, stdout) =>
            error
              ? reject(new Error('esptool failed or timed out'))
              : resolve(stdout),
        );
      });
    } finally {
      await unlink(config).catch(() => undefined);
    }
  };
  const version = await temporary(root, (dir) => run(['version'], dir));
  if (!/\besptool(?:\.py)? v?5\.\d+\.\d+\b/i.test(version))
    throw new Error('esptool v5 required');
  return { path: actual, hash, run };
}

function validWriteLengths(segments: readonly FlashSegment[]): boolean {
  if (segments.length === 1) return segments[0]?.bytes.length === flashBytes;
  const limits = [0x8000, 0x1000, 0x280000];
  return (
    segments.length === limits.length &&
    segments.every((s, i) => s.bytes.length <= limits[i]!)
  );
}
export class EsptoolTransport implements FlashPort {
  constructor(
    private readonly port: string,
    private readonly root: string,
    private readonly run: Runner,
    private readonly active: () => boolean = () => true,
  ) {}
  async identify(): Promise<FlashBoard> {
    return temporary(this.root, async (dir) => {
      const security = await this.run(
        commandFor(this.port, { kind: 'security' }),
        dir,
      );
      const flash = await this.run(
        commandFor(this.port, { kind: 'flash-id' }),
        dir,
      );
      const board = identityFromOutput(this.port, security, flash);
      if (!board) throw new Error('Unknown or protected device');
      return board;
    });
  }
  private async check(board: FlashBoard) {
    if (!sameBoard(board, await this.identify()))
      throw new Error('Board changed');
  }
  async read(
    board: FlashBoard,
    address: number,
    count: number,
  ): Promise<Buffer> {
    await this.check(board);
    return temporary(this.root, async (dir) => {
      await this.run(
        commandFor(this.port, {
          kind: 'read',
          address,
          count,
          name: 'read.bin',
        }),
        dir,
      );
      const bytes = await readLocalBytes(join(dir, 'read.bin'), count);
      if (!bytes || bytes.length !== count)
        throw new Error('Incomplete readback');
      return bytes;
    });
  }
  async write(
    board: FlashBoard,
    segments: readonly FlashSegment[],
  ): Promise<void> {
    if (!segments.every(segmentValid)) throw new Error('Invalid segment hash');
    if (!validWriteLengths(segments))
      throw new Error('Unsupported segment sizes');
    const files =
      segments.length === 1
        ? ['factory.bin']
        : ['bootloader.bin', 'partition-table.bin', 'application.bin'];
    const args = commandFor(this.port, {
      kind: 'write',
      segments: segments.map((s, i) => ({
        address: s.address,
        name: files[i]!,
      })),
    });
    await temporary(this.root, async (dir) => {
      for (const [i, s] of segments.entries()) {
        const path = join(dir, files[i]!);
        await writeFile(path, s.bytes, { flag: 'wx', mode: 0o600 });
        const bytes = await readLocalBytes(path, s.bytes.length);
        if (!bytes || sha256(bytes) !== s.sha256)
          throw new Error('Staged bytes changed');
      }
      await this.check(board);
      if (!this.active()) throw new Error('Workspace closed');
      await this.run(args, dir);
    });
  }
}
