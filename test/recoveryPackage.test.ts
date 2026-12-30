import { createHash } from 'node:crypto';
import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { openRecovery } from '../src/views/recoveryManager';
import { createdPanels } from './support/api';
vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

import { FirmwareArchive } from '../src/build/firmwareArchive';
import {
  buildRecoveryManifest,
  exportRecovery,
} from '../src/build/recoveryPackage';
import { sha256 } from '../src/setup/artifact';
import { image } from './support/firmware';

const app = image('synthetic-not-flashable');
const boot = image('synthetic-not-flashable', 'bootloader');
const capacity = 0x280000;
const partition = Buffer.alloc(0xc00, 0xff);
function record(
  index: number,
  type: number,
  subtype: number,
  offset: number,
  size: number,
  label: string,
) {
  const pos = index * 32;
  partition.fill(0, pos, pos + 32);
  partition.writeUInt16LE(0x50aa, pos);
  partition[pos + 2] = type;
  partition[pos + 3] = subtype;
  partition.writeUInt32LE(offset, pos + 4);
  partition.writeUInt32LE(size, pos + 8);
  partition.write(label, pos + 12);
}
record(0, 1, 2, 0x9000, 0x6000, 'nvs');
record(1, 1, 1, 0xf000, 0x1000, 'phy_init');
record(2, 0, 0, 0x10000, capacity, 'factory');
partition.writeUInt16LE(0xebeb, 96);
createHash('md5')
  .update(partition.subarray(0, 96))
  .digest()
  .copy(partition, 112);
const metadata = {
  flash_files: {
    '0x0': 'bootloader/bootloader.bin',
    '0x8000': 'partition_table/partition-table.bin',
    '0x10000': 'basalt_cardputer_adv.bin',
  },
  flash_settings: { flash_size: '8MB', flash_mode: 'dio', flash_freq: '80m' },
  extra_esptool_args: { chip: 'esp32s3' },
};
const parts = { application: app, bootloader: boot, partition };
const metrics = {
  image: app.length,
  capacity,
  remaining: capacity - app.length,
  minimum: 32768,
};
const project = 'file:synthetic';
let root: string;
let result: string;
let storage: string;
let archive: FirmwareArchive;
beforeEach(async () => {
  root = await mkdtemp(
    join(await realpath(tmpdir()), 'studio-recovery-fixture-'),
  );
  result = join(root, 'result');
  storage = join(root, 'storage');
  await mkdir(result);
  archive = new FirmwareArchive(storage);
  await writeFile(join(result, 'application.bin'), app);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
  await rm(root, { recursive: true, force: true });
});

async function prepare() {
  await writeFile(join(result, 'bootloader.bin'), boot);
  await writeFile(join(result, 'partition-table.bin'), partition);
  await writeFile(join(result, 'flasher_args.json'), JSON.stringify(metadata));
}
async function capture() {
  expect(
    await archive.capture({
      project,
      profile: 'interactive',
      result,
      firmware: metrics,
    }),
  ).toBe('saved');
  const row = (await archive.list(project)).entries[0];
  if (!row) throw new Error('fixture archive failed');
  return row;
}
it('derives only the three observed pinned ESP32-S3 flash ranges and SHA-256 hashes', () => {
  const m = buildRecoveryManifest(metadata, parts, metrics);
  expect(m).toMatchObject({
    schema: 1,
    chip: 'esp32s3',
    flashBytes: 8388608,
    factoryCapacity: capacity,
    files: [
      {
        name: 'bootloader.bin',
        address: 0,
        bytes: boot.length,
        sha256: sha256(boot),
      },
      {
        name: 'partition-table.bin',
        address: 0x8000,
        bytes: partition.length,
        sha256: sha256(partition),
      },
      {
        name: 'application.bin',
        address: 0x10000,
        bytes: app.length,
        sha256: sha256(app),
      },
    ],
  });
  expect(JSON.stringify(m)).not.toContain('partition_table/');
});
it('rejects absent, unexpected, overlapping or unsafe flash metadata and invalid partition bytes', () => {
  for (const invalid of [
    {},
    {
      ...metadata,
      flash_files: { ...metadata.flash_files, '0x9000': 'nvs.bin' },
    },
    {
      ...metadata,
      flash_files: { ...metadata.flash_files, '0x0': '../../private.bin' },
    },
    {
      ...metadata,
      flash_settings: { ...metadata.flash_settings, flash_size: '4MB' },
    },
    { ...metadata, extra_esptool_args: { chip: 'esp32' } },
  ])
    expect(buildRecoveryManifest(invalid, parts, metrics)).toBeUndefined();
  expect(
    buildRecoveryManifest(
      metadata,
      { ...parts, partition: Buffer.alloc(0xc00) },
      metrics,
    ),
  ).toBeUndefined();
  expect(
    buildRecoveryManifest(metadata, parts, { ...metrics, capacity: 65536 }),
  ).toBeUndefined();
});
it('archives complete recovery material with the app and verifies it after restart', async () => {
  await prepare();
  const entry = await capture();
  archive = new FirmwareArchive(storage);
  const pkg = await archive.recovery(project, entry);
  expect(pkg.state).toBe('verified');
  if (pkg.state !== 'verified') return;
  expect(pkg.manifest.files).toHaveLength(3);
  const destination = join(root, 'export');
  expect(await exportRecovery(destination, pkg)).toBe(true);
  expect(await readFile(join(destination, 'application.bin'))).toEqual(app);
  expect(await readFile(join(destination, 'bootloader.bin'))).toEqual(boot);
  expect(await exportRecovery(destination, pkg)).toBe(false);
  expect(await readFile(join(destination, 'partition-table.bin'))).toEqual(
    partition,
  );
  expect(await archive.remove(project, entry.id)).toBe(true);
  expect(await readFile(join(result, 'application.bin'))).toEqual(app);
});
it('does not present legacy/missing build files as a complete package', async () => {
  const entry = await capture();
  expect(await archive.recovery(project, entry)).toEqual({
    state: 'unavailable',
  });
  expect((await archive.verify(project, entry)).state).toBe('verified');
});
it('blocks corrupted, removed or cross-checkout package data', async () => {
  await prepare();
  const entry = await capture();
  const folder = join(storage, 'firmware-v1', entry.id);
  expect(await archive.recovery('other', entry)).toEqual({ state: 'invalid' });
  await writeFile(join(folder, 'bootloader.bin'), Buffer.alloc(304));
  expect(await archive.recovery(project, entry)).toEqual({ state: 'invalid' });
  await rm(join(folder, 'partition-table.bin'));
  expect(await archive.recovery(project, entry)).toEqual({ state: 'invalid' });
});

it('opens the actual command action with the selected archived build and performs explicit export only', async () => {
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  const uri = vscode.Uri.file(root);
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri, index: 0 },
  ]);
  await prepare();
  expect(
    await archive.capture({
      project: uri.toString(),
      profile: 'interactive',
      result,
      firmware: metrics,
    }),
  ).toBe('saved');
  const selected = (await archive.list(uri.toString())).entries[0];
  vi.mocked(vscode.window.showQuickPick).mockResolvedValue({
    label: 'synthetic',
    entry: selected,
  } as never);
  await openRecovery(archive);
  expect(createdPanels.at(-1)?.webview.html).toContain(
    'SYNTHETIC TEST FIXTURE',
  );
  expect(createdPanels.at(-1)?.webview.html).toContain('0x010000');
  expect(createdPanels.at(-1)?.webview.html).not.toContain(root);
  expect(vscode.window.showSaveDialog).not.toHaveBeenCalled();
  vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
    vscode.Uri.file(join(root, 'explicit-export')),
  );
  await openRecovery(archive, true);
  expect(
    await readFile(join(root, 'explicit-export', 'application.bin')),
  ).toEqual(app);
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  await openRecovery(archive, true);
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('Nothing was overwritten'),
  );
});
it('blocks incomplete package export before asking for a destination', async () => {
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  const uri = vscode.Uri.file(root);
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri, index: 0 },
  ]);
  await archive.capture({
    project: uri.toString(),
    profile: 'interactive',
    result,
    firmware: metrics,
  });
  const selected = (await archive.list(uri.toString())).entries[0];
  vi.mocked(vscode.window.showQuickPick).mockResolvedValue({
    label: 'synthetic',
    entry: selected,
  } as never);
  await openRecovery(archive, true);
  expect(vscode.window.showSaveDialog).not.toHaveBeenCalled();
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('Export blocked'),
  );
});
