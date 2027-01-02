import { randomUUID } from 'node:crypto';
import {
  lstat,
  mkdir,
  readdir,
  realpath,
  rmdir,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { join, relative } from 'node:path';

import {
  type FirmwareMetrics,
  type FirmwareProfile,
  isFirmwareProfile,
} from '../core/buildTypes';
import {
  inspectImage,
  maxArtifactBytes,
  readLocalBytes,
  sha256,
} from '../setup/artifact';
import { type BuildSource } from './buildSource';
import {
  candidateLicense,
  candidateManifestName,
  type CandidateSdk,
  candidateSdk,
  readCandidate,
} from './ciCandidate';
import { checkoutKey, validFirmware } from './firmwareHistory';
import {
  buildRecoveryManifest,
  collectRecovery,
  metadataFromManifest,
  recoveryNames,
  type RecoveryPackage,
  saveRecovery,
  verifyRecovery,
} from './recoveryPackage';

export const archiveLimit = 12;
const archiveFolder = 'firmware-v1';
const binName = 'application.bin';
const manifestName = 'manifest.json';
const idPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const hashPattern = /^[a-f0-9]{64}$/;
const commitPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const versionPattern = /^[a-zA-Z0-9._+~-]{1,31}$/;

export type FirmwareEntry = {
  id: string;
  checkout: string;
  profile: FirmwareProfile;
  time: number;
  status: 'passed' | 'candidate';
  version: string;
  bytes: number;
  sha256: string;
  commit?: string;
  source:
    'clean-at-boundaries' | 'dirty-or-changed' | 'unavailable' | 'ci-declared';
  sdk?: CandidateSdk;
  candidateManifestSha256?: string;
  firmware?: FirmwareMetrics;
};

type SaveResult = 'saved' | 'full' | 'invalid' | 'unavailable';
type Inventory = {
  entries: FirmwareEntry[];
  unavailable: number;
  full: boolean;
};
type Verification = { state: 'verified'; path: string } | { state: 'invalid' };

function stringField(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function boundedNumber(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}

function sourceStatus(value: unknown): value is FirmwareEntry['source'] {
  return (
    value === 'clean-at-boundaries' ||
    value === 'dirty-or-changed' ||
    value === 'unavailable'
  );
}

function identity(row: Record<string, unknown>, id: string) {
  return (
    row.id === id &&
    stringField(row.checkout, hashPattern) &&
    isFirmwareProfile(row.profile) &&
    (row.status === 'passed' || row.status === 'candidate')
  );
}

function validProvenance(row: Record<string, unknown>) {
  if (row.status === 'candidate')
    return (
      row.source === 'ci-declared' &&
      stringField(row.commit, /^[a-f0-9]{40}$/) &&
      stringField(row.candidateManifestSha256, hashPattern) &&
      JSON.stringify(row.sdk) === JSON.stringify(candidateSdk)
    );
  if (row.sdk !== undefined || row.candidateManifestSha256 !== undefined)
    return false;
  return (
    sourceStatus(row.source) &&
    (row.source === 'unavailable'
      ? row.commit === undefined
      : stringField(row.commit, commitPattern))
  );
}

function readObject(bytes: Buffer): Record<string, unknown> | undefined {
  const value: unknown = JSON.parse(bytes.toString('utf8'));
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function manifestMetrics(
  row: Record<string, unknown>,
): Pick<FirmwareEntry, 'firmware'> | undefined {
  if (row.firmware === undefined) return {};
  const firmware = validFirmware(row.firmware);
  if (
    !firmware ||
    firmware.image !== row.bytes ||
    firmware.remaining < firmware.minimum
  )
    return undefined;
  return { firmware };
}

function candidateFields(row: Record<string, unknown>) {
  return row.status === 'candidate'
    ? {
        sdk: candidateSdk,
        candidateManifestSha256: String(row.candidateManifestSha256),
      }
    : {};
}
function parseManifest(bytes: Buffer, id: string): FirmwareEntry | undefined {
  const row = readObject(bytes);
  if (!row || !identity(row, id) || !validProvenance(row)) return undefined;
  if (
    !boundedNumber(row.time, 0, 8640000000000000) ||
    !boundedNumber(row.bytes, 1, maxArtifactBytes) ||
    !stringField(row.version, versionPattern) ||
    !stringField(row.sha256, hashPattern)
  )
    return undefined;
  const metrics = manifestMetrics(row);
  if (!metrics) return undefined;
  // Only validated schema values, never metadata-supplied paths.
  return {
    id,
    checkout: String(row.checkout),
    profile: row.profile as FirmwareProfile,
    status: row.status as FirmwareEntry['status'],
    time: row.time,
    bytes: row.bytes,
    version: row.version,
    sha256: row.sha256,
    source: row.source as FirmwareEntry['source'],
    ...(typeof row.commit === 'string' ? { commit: row.commit } : {}),
    ...candidateFields(row),
    ...metrics,
  };
}

function textField(bytes: Buffer, start: number): string {
  const field = bytes.subarray(start, start + 32);
  const end = field.indexOf(0);
  return end < 0 ? '' : field.subarray(0, end).toString('utf8');
}

/** ESP-IDF app descriptor is at the beginning of the first image segment. */
export function advVersion(bytes: Buffer): string | undefined {
  if (
    bytes.length < 144 ||
    bytes.readUInt32LE(28) < 112 ||
    bytes.readUInt32LE(32) !== 0xabcd5432 ||
    textField(bytes, 80) !== 'basalt_cardputer_adv'
  )
    return undefined;
  const version = textField(bytes, 48);
  return versionPattern.test(version) ? version : undefined;
}

function matchesImage(bytes: Buffer, stored: FirmwareEntry): boolean {
  return (
    bytes.length === stored.bytes &&
    sha256(bytes) === stored.sha256 &&
    advVersion(bytes) === stored.version &&
    !inspectImage(bytes).startsWith('invalid')
  );
}

function provenance(
  before?: BuildSource,
  after?: BuildSource,
): Pick<FirmwareEntry, 'commit' | 'source'> {
  if (!before || !after) return { source: 'unavailable' };
  return {
    commit: before.commit,
    source:
      before.clean && after.clean && before.commit === after.commit
        ? 'clean-at-boundaries'
        : 'dirty-or-changed',
  };
}

async function safeDirectory(
  parent: string,
  name: string,
  create = false,
): Promise<string> {
  const path = join(parent, name);
  if (create) await mkdir(path, { recursive: true, mode: 0o700 });
  const stat = await lstat(path);
  const resolved = await realpath(path);
  if (
    !stat.isDirectory() ||
    stat.isSymbolicLink() ||
    relative(parent, resolved) !== name
  )
    throw new Error('Invalid archive directory');
  return resolved;
}

async function readFile(
  folder: string,
  name: string,
  limit: number,
): Promise<Buffer | undefined> {
  try {
    const path = join(folder, name);
    if (relative(folder, await realpath(path)) !== name) return undefined;
    return await readLocalBytes(path, limit);
  } catch {
    return undefined;
  }
}

async function readEntry(
  root: string,
  id: string,
): Promise<FirmwareEntry | undefined> {
  try {
    if (!idPattern.test(id)) return undefined;
    const folder = await safeDirectory(root, id);
    const bytes = await readFile(folder, manifestName, 4096);
    return bytes ? parseManifest(bytes, id) : undefined;
  } catch {
    return undefined;
  }
}

async function removeKnown(folder: string): Promise<void> {
  for (const name of [binName, manifestName, ...recoveryNames]) {
    const path = join(folder, name);
    // unlink a fixed spelling, never recurse into supplied directories.
    try {
      await unlink(path);
    } catch (error) {
      if (!(
        error instanceof Error &&
        'code' in error &&
        error.code === 'ENOENT'
      ))
        throw error;
    }
  }
  await rmdir(folder);
}

type Capture = {
  project: string;
  profile: FirmwareProfile;
  result: string;
  firmware: unknown;
  before?: BuildSource;
  after?: BuildSource;
};

/** Local workspace-scoped storage, with no automatic eviction or external paths. */
export class FirmwareArchive {
  private pending: Promise<unknown> = Promise.resolve();
  constructor(private readonly storage?: string) {}

  private async root(create: boolean): Promise<string | undefined> {
    if (!this.storage) return undefined;
    if (create) await mkdir(this.storage, { recursive: true, mode: 0o700 });
    const stat = await lstat(this.storage);
    if (!stat.isDirectory() || stat.isSymbolicLink()) return undefined;
    return safeDirectory(await realpath(this.storage), archiveFolder, create);
  }

  private exclusive<T>(action: () => Promise<T>): Promise<T> {
    const current = this.pending.then(action);
    this.pending = current.catch(() => undefined);
    return current;
  }

  capture(input: Capture): Promise<SaveResult> {
    return this.exclusive(async () => {
      try {
        const root = await this.root(true);
        if (!root) return 'unavailable';
        if ((await readdir(root)).length >= archiveLimit) return 'full';
        return await this.save(root, input);
      } catch {
        return 'unavailable';
      }
    });
  }

  private async save(root: string, input: Capture): Promise<SaveResult> {
    const firmware = validFirmware(input.firmware);
    const bytes = await readFile(input.result, binName, maxArtifactBytes);
    if (
      !firmware ||
      !bytes ||
      bytes.length !== firmware.image ||
      firmware.remaining < firmware.minimum ||
      inspectImage(bytes).startsWith('invalid')
    )
      return 'invalid';
    const version = advVersion(bytes);
    if (!version) return 'invalid';
    const id = randomUUID();
    const folder = join(root, id);
    await mkdir(folder, { mode: 0o700 });
    try {
      const entry: FirmwareEntry = {
        id,
        checkout: checkoutKey(input.project),
        profile: input.profile,
        status: 'passed',
        time: Date.now(),
        bytes: bytes.length,
        sha256: sha256(bytes),
        version,
        ...provenance(input.before, input.after),
        firmware,
      };
      await writeFile(join(folder, binName), bytes, {
        flag: 'wx',
        mode: 0o600,
      });
      const recovery = await collectRecovery(input.result, bytes, firmware);
      if (recovery) await saveRecovery(folder, recovery);
      await writeFile(join(folder, manifestName), JSON.stringify(entry), {
        flag: 'wx',
        mode: 0o600,
      });
      return 'saved';
    } catch {
      await removeKnown(folder);
      return 'unavailable';
    }
  }

  importCandidate(project: string, source: string): Promise<SaveResult> {
    return this.exclusive(async () => {
      try {
        const candidate = await readCandidate(source);
        if (!candidate) return 'invalid';
        const { manifest, parts, raw, license } = candidate;
        const version = advVersion(parts.application);
        const firmware = {
          image: parts.application.length,
          capacity: 0x280000,
          remaining: 0x280000 - parts.application.length,
          minimum: 32768,
        };
        const recovery = buildRecoveryManifest(
          metadataFromManifest({
            chip: 'esp32s3',
            flashBytes: 8388608,
            flashMode: manifest.flashMode,
            flashFreq: manifest.flashFreq,
          }),
          parts,
          firmware,
        );
        if (
          !version ||
          !recovery ||
          JSON.stringify(recovery.files) !== JSON.stringify(manifest.files)
        )
          return 'invalid';
        const root = await this.root(true);
        if (!root) return 'unavailable';
        if ((await readdir(root)).length >= archiveLimit) return 'full';
        const id = randomUUID(),
          folder = join(root, id);
        await mkdir(folder, { mode: 0o700 });
        try {
          const entry: FirmwareEntry = {
            id,
            checkout: checkoutKey(project),
            profile: manifest.variant,
            status: 'candidate',
            time: Date.now(),
            bytes: parts.application.length,
            sha256: sha256(parts.application),
            version,
            source: 'ci-declared',
            commit: manifest.commit,
            sdk: candidateSdk,
            candidateManifestSha256: sha256(raw),
            firmware,
          };
          for (const [name, data] of [
            [binName, parts.application],
            [candidateManifestName, raw],
            [candidateLicense, license],
          ] as const)
            await writeFile(join(folder, name), data, {
              flag: 'wx',
              mode: 0o600,
            });
          await saveRecovery(folder, { manifest: recovery, parts });
          await writeFile(join(folder, manifestName), JSON.stringify(entry), {
            flag: 'wx',
            mode: 0o600,
          });
          return 'saved';
        } catch {
          await removeKnown(folder);
          return 'unavailable';
        }
      } catch {
        return 'invalid';
      }
    });
  }

  async list(project: string): Promise<Inventory> {
    try {
      const root = await this.root(false);
      if (!root) return { entries: [], unavailable: 0, full: false };
      const names = await readdir(root);
      const rows = await Promise.all(
        names.slice(0, archiveLimit).map((id) => readEntry(root, id)),
      );
      const entries = rows.filter(
        (entry): entry is FirmwareEntry =>
          entry !== undefined && entry.checkout === checkoutKey(project),
      );
      return {
        entries: entries.sort((a, b) => b.time - a.time),
        unavailable: names.length - rows.filter(Boolean).length,
        full: names.length >= archiveLimit,
      };
    } catch {
      return { entries: [], unavailable: 0, full: false };
    }
  }

  private async matchingEntry(project: string, entry: FirmwareEntry) {
    const root = await this.root(false);
    if (!root) return;
    const stored = await readEntry(root, entry.id);
    if (
      !stored ||
      stored.checkout !== checkoutKey(project) ||
      JSON.stringify(stored) !== JSON.stringify(entry)
    )
      return;
    return { stored, folder: await safeDirectory(root, stored.id) };
  }

  async verify(project: string, entry: FirmwareEntry): Promise<Verification> {
    try {
      const matched = await this.matchingEntry(project, entry);
      if (!matched) return { state: 'invalid' };
      const { folder, stored } = matched;
      const bytes = await readFile(folder, binName, maxArtifactBytes);
      if (!bytes || !matchesImage(bytes, stored)) return { state: 'invalid' };
      if (
        stored.status === 'candidate' &&
        (await verifyRecovery(folder, stored)).state !== 'verified'
      )
        return { state: 'invalid' };
      return { state: 'verified', path: join(folder, binName) };
    } catch {
      return { state: 'invalid' };
    }
  }

  async recovery(
    project: string,
    entry: FirmwareEntry,
  ): Promise<RecoveryPackage> {
    try {
      const matched = await this.matchingEntry(project, entry);
      if (!matched) return { state: 'invalid' };
      return await verifyRecovery(matched.folder, matched.stored);
    } catch {
      return { state: 'invalid' };
    }
  }

  remove(project: string, id: string): Promise<boolean> {
    return this.exclusive(async () => {
      try {
        const root = await this.root(false);
        if (!root) return false;
        const entry = await readEntry(root, id);
        if (!entry || entry.checkout !== checkoutKey(project)) return false;
        await removeKnown(await safeDirectory(root, id));
        return true;
      } catch {
        return false;
      }
    });
  }
}
