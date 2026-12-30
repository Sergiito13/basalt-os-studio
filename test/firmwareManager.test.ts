import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareArchive } from '../src/build/firmwareArchive';
import { FirmwareManager } from '../src/views/firmwareManager';
import { createdPanels } from './support/api';
import { budget, image } from './support/firmware';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
let root: string;
let archive: FirmwareArchive;
let manager: FirmwareManager;
let project: string;
async function picked() {
  const entry = (await archive.list(project)).entries[0];
  if (!entry) throw new Error('Expected archived entry');
  return { label: 'ADV interactive', entry };
}

beforeEach(async () => {
  root = await mkdtemp(
    join(await realpath(tmpdir()), 'firmware-manager-fixture-'),
  );
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  const uri = vscode.Uri.file(root);
  project = uri.toString();
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri, index: 0 },
  ]);
  const result = join(root, 'result');
  await mkdir(result);
  const bytes = image();
  await writeFile(join(result, 'application.bin'), bytes);
  archive = new FirmwareArchive(join(root, 'storage'));
  await archive.capture({
    project,
    profile: 'interactive',
    result,
    firmware: budget(bytes),
  });
  manager = new FirmwareManager(archive);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
  await rm(root, { recursive: true, force: true });
});

it('selects and verifies through the public command action without starting a task', async () => {
  vi.mocked(vscode.window.showQuickPick).mockImplementationOnce(picked);
  await manager.open(false);
  expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
    expect.stringContaining('Verified local ADV application BIN'),
    { modal: true },
  );
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});

it('requires explicit deletion confirmation and keeps checkout history separate', async () => {
  vi.mocked(vscode.window.showQuickPick).mockImplementation(picked);
  await manager.open(true);
  expect((await archive.list(project)).entries).toHaveLength(1);
  vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce({
    title: 'Delete archived BIN',
  });
  await manager.open(true);
  expect((await archive.list(project)).entries).toHaveLength(0);
  expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
    expect.stringContaining('Archived BIN deleted'),
  );
});

it('rejects untrusted workspace, changed file and empty inventory', async () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  await manager.open(false);
  expect(vscode.window.showQuickPick).not.toHaveBeenCalled();
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
  vi.mocked(vscode.window.showQuickPick).mockImplementationOnce(picked);
  vi.spyOn(archive, 'verify').mockResolvedValueOnce({ state: 'invalid' });
  await manager.open(false);
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('missing, changed or invalid'),
  );
  vi.spyOn(archive, 'list').mockResolvedValueOnce({
    entries: [],
    unavailable: 1,
    full: true,
  });
  await manager.open(false);
  expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
    expect.stringContaining('storage full'),
  );
});

it('compares two captured same-profile BINs through selection, verifies each and displays no paths', async () => {
  const result = join(root, 'result');
  const bytes = image('synthetic-2');
  await writeFile(join(result, 'application.bin'), bytes);
  await archive.capture({
    project,
    profile: 'interactive',
    result,
    firmware: budget(bytes),
  });
  await archive.capture({
    project,
    profile: 'smoke',
    result,
    firmware: budget(bytes),
  });
  const spy = vi.spyOn(archive, 'verify');
  vi.mocked(vscode.window.showQuickPick).mockImplementation(async (items) => {
    const choices = await items;
    // The smoke record has no second candidate and is excluded.
    expect(
      choices.every((option) => option.label.includes('interactive')),
    ).toBe(true);
    return choices[0];
  });
  await manager.compare();
  expect(spy).toHaveBeenCalledTimes(2);
  expect(createdPanels[0]?.webview.html).toContain('Different hashes');
  expect(createdPanels[0]?.webview.html).toContain('Free partition reserve');
  expect(createdPanels[0]?.webview.html).not.toContain(root);
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  expect((await archive.list(project)).entries).toHaveLength(3);
  const old = createdPanels.length;
  spy.mockResolvedValueOnce({ state: 'invalid' });
  await manager.compare();
  expect(createdPanels).toHaveLength(old);
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('Comparison cancelled'),
  );
});
