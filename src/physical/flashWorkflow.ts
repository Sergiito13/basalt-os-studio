import type { RecoveryPackage } from '../build/recoveryPackage';
import { isSerialPort } from '../serial/serialTransport';
import { sha256 } from '../setup/artifact';

export const flashBytes = 8 * 1024 * 1024;
const hashPattern = /^[a-f0-9]{64}$/;
const macPattern = /^(?:[a-f0-9]{2}:){5}[a-f0-9]{2}$/;
const commitPattern = /^[a-f0-9]{40}$/;
const layout = [
  { name: 'bootloader.bin', part: 'bootloader', address: 0, limit: 0x8000 },
  {
    name: 'partition-table.bin',
    part: 'partition',
    address: 0x8000,
    limit: 0x1000,
  },
  {
    name: 'application.bin',
    part: 'application',
    address: 0x10000,
    limit: 0x280000,
  },
] as const;
export type FlashBoard = {
  port: string;
  mac: string;
  chip: 'esp32s3';
  flashBytes: number;
};
export type FlashSegment = { address: number; bytes: Buffer; sha256: string };
export type FlashTarget = {
  commit: string;
  applicationSha256: string;
  segments: readonly FlashSegment[];
};
export type FlashBackup = { board: FlashBoard; bytes: Buffer; sha256: string };
export type FlashResult = 'verified' | 'blocked' | 'cancelled' | 'uncertain';
export type FlashEvent = {
  time?: number;
  step:
    | 'identity'
    | 'backup'
    | 'approval'
    | 'write'
    | 'readback'
    | 'result'
    | 'boot';
  result: 'passed' | 'blocked' | 'cancelled' | 'uncertain';
  board?: FlashBoard;
  commit?: string;
  sha256?: string;
};
export interface FlashPort {
  identify(this: void): Promise<FlashBoard>;
  read(
    this: void,
    board: FlashBoard,
    address: number,
    count: number,
  ): Promise<Buffer>;
  write(
    this: void,
    board: FlashBoard,
    segments: readonly FlashSegment[],
  ): Promise<void>;
}
export type FlashEnvironment = {
  port: FlashPort;
  store: {
    load(board: FlashBoard): Promise<FlashBackup | undefined>;
    save(backup: FlashBackup): Promise<boolean>;
  };
  record(event: FlashEvent): Promise<void>;
  confirmBackup(board: FlashBoard): Promise<boolean>;
  confirmWrite(
    board: FlashBoard,
    target: FlashTarget | 'factory',
    backupSha256: string,
  ): Promise<boolean>;
  active(): boolean;
};
export function validBoard(b: FlashBoard): boolean {
  return (
    b.chip === 'esp32s3' &&
    b.flashBytes === flashBytes &&
    isSerialPort(b.port) &&
    macPattern.test(b.mac) &&
    b.mac !== '00:00:00:00:00:00' &&
    b.mac !== 'ff:ff:ff:ff:ff:ff'
  );
}
export function sameBoard(a: FlashBoard, b: FlashBoard): boolean {
  return validBoard(a) && validBoard(b) && a.port === b.port && a.mac === b.mac;
}
export function segmentValid(s: FlashSegment): boolean {
  return (
    Buffer.isBuffer(s.bytes) &&
    s.bytes.length > 0 &&
    hashPattern.test(s.sha256) &&
    sha256(s.bytes) === s.sha256
  );
}
function targetValid(t: FlashTarget): boolean {
  return (
    commitPattern.test(t.commit) &&
    t.segments.length === layout.length &&
    t.segments.every(
      (s, i) =>
        s.address === layout[i]?.address &&
        s.bytes.length <= layout[i].limit &&
        segmentValid(s),
    ) &&
    t.segments[2]?.sha256 === t.applicationSha256
  );
}
function manifestValid(
  m: Extract<RecoveryPackage, { state: 'verified' }>['manifest'],
): boolean {
  return (
    m.flashBytes === flashBytes &&
    m.chip === 'esp32s3' &&
    m.factoryCapacity === 0x280000 &&
    m.files.length === layout.length
  );
}
export function createFlashTarget(
  pkg: RecoveryPackage,
): FlashTarget | undefined {
  if (
    pkg.state !== 'verified' ||
    !pkg.provenance.commit ||
    !['ci-declared', 'clean-at-boundaries'].includes(pkg.provenance.source) ||
    !manifestValid(pkg.manifest)
  )
    return;
  const segments: FlashSegment[] = [];
  for (const item of layout) {
    const file = pkg.manifest.files.find((f) => f.name === item.name),
      bytes = pkg.parts[item.part];
    if (!file || file.address !== item.address || file.bytes !== bytes.length)
      return;
    segments.push({
      address: item.address,
      bytes: Buffer.from(bytes),
      sha256: file.sha256,
    });
  }
  const target = {
    commit: pkg.provenance.commit,
    applicationSha256: segments[2]!.sha256,
    segments,
  };
  return targetValid(target) ? target : undefined;
}
export function backupValid(b: FlashBackup, board: FlashBoard): boolean {
  // A changed COM port is permitted for an existing backup; MAC is immutable identity.
  return (
    validBoard(b.board) &&
    b.board.mac === board.mac &&
    b.bytes.length === flashBytes &&
    sha256(b.bytes) === b.sha256
  );
}
async function assertActive(env: FlashEnvironment, board: FlashBoard) {
  if (
    !env.active() ||
    !sameBoard(board, await env.port.identify()) ||
    !env.active()
  )
    throw new Error('board changed');
}
async function backup(env: FlashEnvironment, board: FlashBoard) {
  const existing = await env.store.load(board);
  if (existing) {
    if (!backupValid(existing, board)) throw new Error('backup invalid');
    return existing;
  }
  if (!(await env.confirmBackup(board))) return;
  await assertActive(env, board);
  const bytes = await env.port.read(board, 0, flashBytes);
  await assertActive(env, board);
  const second = await env.port.read(board, 0, flashBytes);
  await assertActive(env, board);
  if (bytes.length !== flashBytes || !bytes.equals(second))
    throw new Error('backup differs');
  const saved = { board, bytes, sha256: sha256(bytes) };
  if (!(await env.store.save(saved))) throw new Error('backup unavailable');
  const check = await env.store.load(board);
  if (!check || !backupValid(check, board) || check.sha256 !== saved.sha256)
    throw new Error('backup readback failed');
  return check;
}
class FlashRun {
  private writing = false;
  private board?: FlashBoard;
  constructor(
    private readonly env: FlashEnvironment,
    private readonly target: FlashTarget | 'factory' | 'backup',
  ) {}
  private log(
    step: FlashEvent['step'],
    result: FlashEvent['result'],
    hash?: string,
  ) {
    const provenance =
      typeof this.target === 'string'
        ? {}
        : { commit: this.target.commit, sha256: this.target.applicationSha256 };
    return this.env.record({
      step,
      result,
      ...(this.board ? { board: this.board } : {}),
      ...provenance,
      ...(hash ? { sha256: hash } : {}),
    });
  }
  private async prepare(board: FlashBoard): Promise<FlashBackup | undefined> {
    const saved =
      this.target === 'factory'
        ? await this.env.store.load(board)
        : await backup(this.env, board);
    if (!saved) {
      if (this.target === 'factory')
        throw new Error('factory backup unavailable');
      return;
    }
    if (!backupValid(saved, board)) throw new Error('backup invalid');
    await this.log('backup', 'passed', saved.sha256);
    return saved;
  }
  private async verify(board: FlashBoard, segments: readonly FlashSegment[]) {
    for (const s of segments) {
      await assertActive(this.env, board);
      const read = await this.env.port.read(board, s.address, s.bytes.length);
      if (read.length !== s.bytes.length || sha256(read) !== s.sha256)
        throw new Error('readback mismatch');
    }
    await assertActive(this.env, board);
    await this.log('readback', 'passed');
  }
  private async program(
    board: FlashBoard,
    target: FlashTarget | 'factory',
    saved: FlashBackup,
  ): Promise<FlashResult> {
    if (
      !this.env.active() ||
      !(await this.env.confirmWrite(board, target, saved.sha256))
    ) {
      await this.log('approval', 'cancelled');
      return 'cancelled';
    }
    await this.log('approval', 'passed');
    await assertActive(this.env, board);
    const segments =
      target === 'factory'
        ? [
            {
              address: 0,
              bytes: Buffer.from(saved.bytes),
              sha256: saved.sha256,
            },
          ]
        : target.segments;
    if (
      !segments.every(segmentValid) ||
      (target !== 'factory' && !targetValid(target))
    )
      throw new Error('hash changed');
    await this.log(
      'write',
      'uncertain',
      target === 'factory' ? saved.sha256 : undefined,
    );
    if (!this.env.active()) throw new Error('workspace closed');
    this.writing = true;
    await this.env.port.write(board, segments);
    await this.log(
      'write',
      'passed',
      target === 'factory' ? saved.sha256 : undefined,
    );
    await this.verify(board, segments);
    await this.log('result', 'passed');
    return 'verified';
  }
  private validRequest(): boolean {
    return (
      this.env.active() &&
      (typeof this.target === 'string' || targetValid(this.target))
    );
  }
  async execute(): Promise<FlashResult> {
    try {
      if (!this.validRequest()) throw new Error('invalid target');
      const board = await this.env.port.identify();
      if (!validBoard(board) || !this.env.active())
        throw new Error('invalid board');
      this.board = board;
      await this.log('identity', 'passed');
      const saved = await this.prepare(board);
      if (!saved) {
        await this.log('result', 'cancelled');
        return 'cancelled';
      }
      if (this.target === 'backup') {
        await this.log('result', 'passed', saved.sha256);
        return 'verified';
      }
      return await this.program(board, this.target, saved);
    } catch {
      const result = this.writing ? 'uncertain' : 'blocked';
      try {
        await this.log('result', result);
      } catch {
        /* No further write if audit unavailable. */
      }
      return result;
    }
  }
}
export async function runFlash(
  env: FlashEnvironment,
  target: FlashTarget | 'factory' | 'backup',
): Promise<FlashResult> {
  const copy =
    typeof target === 'string'
      ? target
      : {
          ...target,
          segments: target.segments.map((s) => ({
            ...s,
            bytes: Buffer.from(s.bytes),
          })),
        };
  return new FlashRun(env, copy).execute();
}
