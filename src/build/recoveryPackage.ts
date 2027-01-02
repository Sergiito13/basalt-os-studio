import { createHash } from 'node:crypto';
import { lstat, mkdir, realpath, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';

import {
  type FirmwareMetrics,
  type FirmwareProfile,
  recordOf,
} from '../core/buildTypes';
import {
  inspectImage,
  maxArtifactBytes,
  readLocalBytes,
  sha256,
} from '../setup/artifact';
import {
  candidateLicense,
  candidateLicenseHash,
  candidateManifestName,
  candidateRead,
  type CandidateSdk,
  candidateSdk,
  parseCandidate,
} from './ciCandidate';
const flashBytes = 8 * 1024 * 1024;
const manifestName = 'recovery-manifest.json';
export const recoveryNames = [
  'bootloader.bin',
  'partition-table.bin',
  manifestName,
  candidateManifestName,
  candidateLicense,
] as const;
const layout = [
  {
    name: 'bootloader.bin',
    source: 'bootloader/bootloader.bin',
    address: 0,
    limit: 0x8000,
    role: 'bootloader',
  },
  {
    name: 'partition-table.bin',
    source: 'partition_table/partition-table.bin',
    address: 0x8000,
    limit: 0x1000,
    role: 'partition',
  },
  {
    name: 'application.bin',
    source: 'basalt_cardputer_adv.bin',
    address: 0x10000,
    limit: flashBytes - 0x10000,
    role: 'application',
  },
] as const;
type Parts = Record<(typeof layout)[number]['role'], Buffer>;
type FileRecord = {
  name: string;
  address: number;
  bytes: number;
  sha256: string;
};
type Manifest = {
  schema: 1;
  chip: 'esp32s3';
  flashBytes: number;
  flashMode: string;
  flashFreq: string;
  factoryCapacity: number;
  files: FileRecord[];
};
type Provenance = {
  profile: FirmwareProfile;
  version: string;
  time: number;
  source:
    'clean-at-boundaries' | 'dirty-or-changed' | 'unavailable' | 'ci-declared';
  commit?: string;
  sdk?: CandidateSdk;
  candidateManifestSha256?: string;
};
type RecoveryEntry = Provenance & {
  sha256: string;
  firmware?: FirmwareMetrics;
};
export type RecoveryPackage =
  | {
      state: 'verified';
      manifest: Manifest;
      parts: Parts;
      provenance: Provenance;
      candidateFiles?: { raw: Buffer; license: Buffer };
    }
  | { state: 'unavailable' | 'invalid' };

type PartitionRow = {
  type: number;
  subtype: number;
  offset: number;
  size: number;
  label: string;
};
function matchesRow(bytes: Buffer, index: number, row: PartitionRow): boolean {
  const pos = index * 32,
    label = Buffer.alloc(16);
  label.write(row.label);
  return (
    bytes.readUInt16LE(pos) === 0x50aa &&
    bytes[pos + 2] === row.type &&
    bytes[pos + 3] === row.subtype &&
    bytes.readUInt32LE(pos + 4) === row.offset &&
    bytes.readUInt32LE(pos + 8) === row.size &&
    bytes.subarray(pos + 12, pos + 28).equals(label) &&
    bytes.readUInt32LE(pos + 28) === 0
  );
}
function footerValid(bytes: Buffer): boolean {
  return (
    bytes.readUInt16LE(96) === 0xebeb &&
    bytes.subarray(98, 112).every((byte) => byte === 0xff) &&
    bytes
      .subarray(112, 128)
      .equals(createHash('md5').update(bytes.subarray(0, 96)).digest()) &&
    bytes.subarray(128).every((byte) => byte === 0xff)
  );
}
function partitionValid(bytes: Buffer, capacity: number): boolean {
  if (
    bytes.length !== 0xc00 ||
    capacity <= 0 ||
    capacity > flashBytes - 0x10000
  )
    return false;
  const rows = [
    { type: 1, subtype: 2, offset: 0x9000, size: 0x6000, label: 'nvs' },
    { type: 1, subtype: 1, offset: 0xf000, size: 0x1000, label: 'phy_init' },
    { type: 0, subtype: 0, offset: 0x10000, size: capacity, label: 'factory' },
  ];
  return (
    rows.every((row, index) => matchesRow(bytes, index, row)) &&
    footerValid(bytes)
  );
}
function layoutMatches(files: Record<string, unknown>): boolean {
  if (Object.keys(files).length !== layout.length) return false;
  return layout.every((item) => {
    const expected = Object.entries(files).filter(
      ([key]) => /^0x[0-9a-f]{1,6}$/i.test(key) && Number(key) === item.address,
    );
    return expected.length === 1 && expected[0]?.[1] === item.source;
  });
}
function supportedSettings(
  settings: Record<string, unknown>,
): Pick<Manifest, 'flashMode' | 'flashFreq'> | undefined {
  if (
    typeof settings.flash_mode !== 'string' ||
    !['dio', 'dout', 'qio', 'qout'].includes(settings.flash_mode) ||
    typeof settings.flash_freq !== 'string' ||
    !['20m', '26m', '40m', '80m'].includes(settings.flash_freq)
  )
    return;
  return { flashMode: settings.flash_mode, flashFreq: settings.flash_freq };
}
function flashSettings(
  metadata: unknown,
): Pick<Manifest, 'flashMode' | 'flashFreq'> | undefined {
  const root = recordOf(metadata);
  if (!root) return;
  const files = recordOf(root.flash_files),
    settings = recordOf(root.flash_settings),
    extra = recordOf(root.extra_esptool_args);
  if (
    !files ||
    !layoutMatches(files) ||
    extra?.chip !== 'esp32s3' ||
    settings?.flash_size !== '8MB'
  )
    return;
  // Encrypted/signed artifacts require a separate profile. No encrypted role accepted.
  if (
    ['bootloader', 'partition-table', 'app'].some((key) => {
      const role = recordOf(root[key]);
      return (
        role?.encrypted !== undefined &&
        role.encrypted !== false &&
        role.encrypted !== 'false'
      );
    })
  )
    return;
  return supportedSettings(settings);
}
function partsValid(parts: Parts, metrics: FirmwareMetrics): boolean {
  return (
    partitionValid(parts.partition, metrics.capacity) &&
    metrics.image === parts.application.length &&
    metrics.remaining === metrics.capacity - metrics.image &&
    metrics.remaining >= metrics.minimum &&
    metrics.minimum >= 32768 &&
    !inspectImage(parts.application).startsWith('invalid') &&
    !inspectImage(parts.bootloader).startsWith('invalid')
  );
}

export function buildRecoveryManifest(
  metadata: unknown,
  parts: Parts,
  metrics: FirmwareMetrics,
): Manifest | undefined {
  const settings = flashSettings(metadata);
  if (!settings || !partsValid(parts, metrics)) return;
  const files: FileRecord[] = [];
  for (const item of layout) {
    const bytes = parts[item.role];
    if (
      !bytes.length ||
      bytes.length > item.limit ||
      (item.role === 'application' && bytes.length > metrics.capacity)
    )
      return;
    files.push({
      name: item.name,
      address: item.address,
      bytes: bytes.length,
      sha256: sha256(bytes),
    });
  }
  return {
    schema: 1,
    chip: 'esp32s3',
    flashBytes,
    ...settings,
    factoryCapacity: metrics.capacity,
    files,
  };
}

async function safeRead(
  folder: string,
  name: string,
  limit: number,
): Promise<Buffer | undefined> {
  try {
    const path = join(folder, name);
    if (relative(await realpath(folder), await realpath(path)) !== name) return;
    return await readLocalBytes(path, limit);
  } catch {
    return;
  }
}

async function readParts(
  folder: string,
  app: Buffer,
): Promise<Parts | undefined> {
  const bootloader = await safeRead(folder, 'bootloader.bin', 0x8000);
  const partition = await safeRead(folder, 'partition-table.bin', 0x1000);
  return bootloader && partition
    ? { bootloader, partition, application: app }
    : undefined;
}

export async function collectRecovery(
  result: string,
  app: Buffer,
  metrics: FirmwareMetrics,
) {
  try {
    const metadata = await safeRead(result, 'flasher_args.json', 16384);
    const parts = await readParts(result, app);
    if (!metadata || !parts) return;
    const manifest = buildRecoveryManifest(
      JSON.parse(metadata.toString('utf8')),
      parts,
      metrics,
    );
    return manifest ? { manifest, parts } : undefined;
  } catch {
    return;
  }
}

export async function saveRecovery(
  folder: string,
  collected: NonNullable<Awaited<ReturnType<typeof collectRecovery>>>,
) {
  await writeFile(join(folder, 'bootloader.bin'), collected.parts.bootloader, {
    flag: 'wx',
    mode: 0o600,
  });
  await writeFile(
    join(folder, 'partition-table.bin'),
    collected.parts.partition,
    { flag: 'wx', mode: 0o600 },
  );
  await writeFile(
    join(folder, manifestName),
    JSON.stringify(collected.manifest),
    { flag: 'wx', mode: 0o600 },
  );
}

export function metadataFromManifest(manifest: unknown): unknown {
  const row = recordOf(manifest);
  if (!row) return;
  return {
    extra_esptool_args: { chip: row.chip },
    flash_settings: {
      flash_size: row.flashBytes === flashBytes ? '8MB' : undefined,
      flash_mode: row.flashMode,
      flash_freq: row.flashFreq,
    },
    flash_files: Object.fromEntries(
      layout.map((item) => ['0x' + item.address.toString(16), item.source]),
    ),
  };
}

async function manifestPresence(
  folder: string,
): Promise<'present' | 'unavailable' | 'invalid'> {
  try {
    await lstat(join(folder, manifestName));
    return 'present';
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT'
      ? 'unavailable'
      : 'invalid';
  }
}
function provenanceOf(entry: RecoveryEntry): Provenance {
  const {
    profile,
    version,
    time,
    source,
    commit,
    sdk,
    candidateManifestSha256,
  } = entry;
  return {
    profile,
    version,
    time,
    source,
    ...(commit ? { commit } : {}),
    ...(sdk ? { sdk } : {}),
    ...(candidateManifestSha256 ? { candidateManifestSha256 } : {}),
  };
}
function candidateMatches(
  raw: Buffer,
  entry: RecoveryEntry,
  manifest: Manifest,
): boolean {
  const candidate = parseCandidate(raw);
  return (
    !!candidate &&
    candidate.commit === entry.commit &&
    candidate.variant === entry.profile &&
    JSON.stringify(candidate.files) === JSON.stringify(manifest.files) &&
    candidate.flashMode === manifest.flashMode &&
    candidate.flashFreq === manifest.flashFreq &&
    JSON.stringify(entry.sdk) === JSON.stringify(candidateSdk)
  );
}
async function verifiedCandidate(
  folder: string,
  entry: RecoveryEntry,
  manifest: Manifest,
) {
  const raw = await candidateRead(folder, candidateManifestName, 4096);
  const license = await candidateRead(folder, candidateLicense, 4096);
  if (
    !raw ||
    !license ||
    sha256(raw) !== entry.candidateManifestSha256 ||
    sha256(license) !== candidateLicenseHash
  )
    return;
  if (!candidateMatches(raw, entry, manifest)) return;
  return { raw, license };
}
async function finishRecovery(
  folder: string,
  entry: RecoveryEntry,
  manifest: Manifest,
  parts: Parts,
): Promise<RecoveryPackage> {
  const candidateFiles =
    entry.source === 'ci-declared'
      ? await verifiedCandidate(folder, entry, manifest)
      : undefined;
  if (entry.source === 'ci-declared' && !candidateFiles)
    return { state: 'invalid' };
  return {
    state: 'verified',
    manifest,
    parts,
    ...(candidateFiles ? { candidateFiles } : {}),
    provenance: provenanceOf(entry),
  };
}
export async function verifyRecovery(
  folder: string,
  entry: RecoveryEntry,
): Promise<RecoveryPackage> {
  try {
    const status = await manifestPresence(folder);
    if (status !== 'present') return { state: status };
    const manifestBytes = await safeRead(folder, manifestName, 4096);
    const app = await safeRead(folder, 'application.bin', maxArtifactBytes);
    if (
      !manifestBytes ||
      !app ||
      !entry.firmware ||
      sha256(app) !== entry.sha256
    )
      return { state: 'invalid' };
    const parts = await readParts(folder, app);
    if (!parts) return { state: 'invalid' };
    const stored: unknown = JSON.parse(manifestBytes.toString('utf8'));
    const manifest = buildRecoveryManifest(
      metadataFromManifest(stored),
      parts,
      entry.firmware,
    );
    if (!manifest || JSON.stringify(manifest) !== JSON.stringify(stored))
      return { state: 'invalid' };
    return await finishRecovery(folder, entry, manifest, parts);
  } catch {
    return { state: 'invalid' };
  }
}

/** Explicit new directory only. Never overwrite or package user data, tools, or credentials. */
export async function exportRecovery(
  destination: string,
  pkg: Extract<RecoveryPackage, { state: 'verified' }>,
): Promise<boolean> {
  try {
    const parent = dirname(destination);
    if (
      (await lstat(parent)).isSymbolicLink() ||
      (await realpath(parent)) !== parent
    )
      return false;
    const metrics = {
      image: pkg.parts.application.length,
      capacity: pkg.manifest.factoryCapacity,
      remaining: pkg.manifest.factoryCapacity - pkg.parts.application.length,
      minimum: 32768,
    };
    const verified = buildRecoveryManifest(
      metadataFromManifest(pkg.manifest),
      pkg.parts,
      metrics,
    );
    if (!verified || JSON.stringify(verified) !== JSON.stringify(pkg.manifest))
      return false;
    await mkdir(destination, { mode: 0o700 });
    for (const item of layout)
      await writeFile(join(destination, item.name), pkg.parts[item.role], {
        flag: 'wx',
        mode: 0o600,
      });
    if (pkg.candidateFiles) {
      await writeFile(
        join(destination, candidateManifestName),
        pkg.candidateFiles.raw,
        { flag: 'wx', mode: 0o600 },
      );
      await writeFile(
        join(destination, candidateLicense),
        pkg.candidateFiles.license,
        { flag: 'wx', mode: 0o600 },
      );
    }
    // Manifest last: interrupted exports are visibly incomplete, never considered a package.
    await writeFile(
      join(destination, manifestName),
      JSON.stringify({ ...verified, provenance: pkg.provenance }, null, 2) +
        '\n',
      { flag: 'wx', mode: 0o600 },
    );
    return true;
  } catch {
    return false;
  }
}
