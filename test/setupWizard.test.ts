import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareHistory } from '../src/build/firmwareHistory';
import type { Preflight } from '../src/setup/preflight';
import { setupHtml } from '../src/views/setupHtml';
import { SetupWizard } from '../src/views/setupWizard';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

const snapshot: Preflight = {
  project: '<fixture>',
  profile: 'interactive',
  workflow: true,
  tools: [],
  artifact: { state: 'missing' },
  serial: 'Disconnected',
};
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('renders a script-free snapshot, escapes untrusted labels and distinguishes historical reserve', () => {
  const html = setupHtml(snapshot);
  expect(html).toContain('&lt;fixture&gt;');
  expect(html).not.toContain('<script');
  expect(html).toContain("default-src 'none'");
  expect(html).toContain('Physical ADV: pending');
  expect(html).toContain(
    'Studio uses disposable build directories and retains verified archives',
  );
  const historical = setupHtml({
    ...snapshot,
    artifact: {
      state: 'observed',
      integrity: 'invalid or unsupported ESP32-S3 image',
      bytes: 42,
      sha256: 'abc',
    },
    latest: {
      checkout: 'a'.repeat(64),
      profile: 'interactive',
      time: 1,
      status: 'passed',
      firmware: { image: 100, capacity: 200, remaining: 100, minimum: 32 },
    },
  });
  expect(historical).toContain('Past gate passed');
  expect(historical).toContain(
    'Not bound to the current source or candidate binary',
  );
  expect(historical).toContain('invalid or unsupported ESP32-S3 image');
  expect(historical).toContain('Profile and provenance not established');
  expect(
    setupHtml({ ...snapshot, artifact: { state: 'unavailable' } }),
  ).toContain('Unsafe, unreadable');
});

it('opens only after explicit trusted project and profile, reuses the panel, and never starts tasks', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-wizard-'));
  const collect = vi.fn().mockResolvedValue(snapshot);
  const pick = vi.fn().mockResolvedValue('interactive');
  const history = new FirmwareHistory();
  const wizard = new SetupWizard(history, () => 'Disconnected', collect, pick);
  try {
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
    await wizard.open();
    expect(pick).not.toHaveBeenCalled();
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
    await wizard.open();
    expect(pick).not.toHaveBeenCalled();
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    ]);
    const project = vscode.Uri.file(root).toString();
    history.add(
      {
        project,
        name: 'fixture',
        operation: 'interactive',
        status: 'passed',
        firmware: { image: 100, capacity: 200, remaining: 100, minimum: 32 },
      },
      1,
    );
    history.add(
      { project, name: 'fixture', operation: 'smoke', status: 'passed' },
      2,
    );
    history.add(
      { project, name: 'fixture', operation: 'interactive', status: 'failed' },
      3,
    );
    pick.mockResolvedValueOnce(undefined);
    await wizard.open();
    expect(collect).not.toHaveBeenCalled();
    await wizard.open();
    expect(collect).toHaveBeenCalledTimes(1);
    expect(collect.mock.calls[0]?.[5]).toMatchObject({
      profile: 'interactive',
      status: 'failed',
      time: 3,
    });
    expect(createdPanels[0]?.webview.html).toContain('First connection');
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      'basaltStudio.setup',
      'Cardputer ADV setup',
      vscode.ViewColumn.One,
      { enableScripts: false, localResourceRoots: [] },
    );
    await wizard.open();
    expect(createdPanels).toHaveLength(1);
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    wizard.workspaceChanged();
    expect(createdPanels[0]?.dispose).toHaveBeenCalled();
    await wizard.open();
    expect(createdPanels).toHaveLength(2);
  } finally {
    wizard.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('does not publish an in-flight result after the chosen checkout closes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-wizard-stale-'));
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    const folders = vi
      .spyOn(vscode.workspace, 'workspaceFolders', 'get')
      .mockReturnValue([
        { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
      ]);
    const collect = vi.fn(() => {
      folders.mockReturnValue([]);
      return Promise.resolve(snapshot);
    });
    const wizard = new SetupWizard(
      new FirmwareHistory(),
      () => 'Disconnected',
      collect,
      () => Promise.resolve('interactive'),
    );
    await wizard.open();
    expect(collect).toHaveBeenCalled();
    expect(createdPanels).toHaveLength(0);
    wizard.dispose();
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
