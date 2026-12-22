import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { BridgeSession } from '../src/simulator/bridgeSession';
import { previewHtml } from '../src/views/previewHtml';
import { SimulatorPreview } from '../src/views/simulatorPreview';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('renders an ADV canvas, nonce-bound script and controls without outside resources', () => {
  const html = previewHtml('fixture');
  expect(html).toContain('Cardputer ADV');
  expect(html).toContain('240 &times; 135 px');
  expect(html).toContain("default-src 'none'");
  expect(html).toContain("script-src 'nonce-fixture'");
  expect(html).toContain('<script nonce="fixture">');
  expect(html).toContain('canvas id="lcd" width="240" height="135"');
  expect(html).not.toMatch(/https?:|<iframe|on(?:click|load)=/i);
  expect(html.match(/class="key-row"/g)).toHaveLength(4);
  expect(html.match(/class="key /g)).toHaveLength(56);
  expect(html).toContain('RAM-only demo');
});

it('opens one panel, never auto-starts, reveals it and reopens after disposal', async () => {
  const start = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(() => undefined);
  const preview = new SimulatorPreview();
  preview.open();
  const create = vi.mocked(vscode.window.createWebviewPanel);
  expect(create).toHaveBeenCalledWith(
    'basaltStudio.simulatorPreview',
    'BasaltOS Simulator',
    vscode.ViewColumn.One,
    { enableScripts: true, localResourceRoots: [] },
  );
  const first = createdPanels[0];
  expect(first?.webview.html).toContain('nonce-');
  first?.message({ type: 'ready' });
  expect(first?.webview.postMessage).toHaveBeenCalledWith({
    type: 'status',
    status: 'stopped',
  });
  first?.message({ type: 'key', code: 999 });
  first?.message({ type: 'start' });
  await vi.waitFor(() =>
    expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
  );
  expect(start).not.toHaveBeenCalled();
  preview.open();
  expect(create).toHaveBeenCalledTimes(1);
  expect(first?.reveal).toHaveBeenCalledTimes(1);
  first?.dispose();
  preview.open();
  expect(create).toHaveBeenCalledTimes(2);
  preview.dispose();
  expect(createdPanels[1]?.dispose).toHaveBeenCalledTimes(1);
});

it('requires a trusted local recognized project and fixed built bridge before explicit launch', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-preview-'));
  const preview = new SimulatorPreview();
  const launch = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(() => undefined);
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    ]);
    preview.open();
    const panel = createdPanels[0];
    panel?.message({ type: 'start' });
    await vi.waitFor(() =>
      expect(panel?.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'error',
      }),
    );
    expect(launch).not.toHaveBeenCalled();
    const dir = join(root, 'build', 'desktop-debug', 'simulator');
    await mkdir(dir, { recursive: true });
    const binary = join(
      dir,
      process.platform === 'win32'
        ? 'basalt_studio_bridge.exe'
        : 'basalt_studio_bridge',
    );
    await writeFile(binary, 'synthetic never executed');
    if (process.platform !== 'win32') await chmod(binary, 0o755);
    panel?.message({ type: 'start' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    expect(launch.mock.calls[0]?.[0]).toContain('basalt_studio_bridge');
    panel?.message({ type: 'stop' });
    await vi.waitFor(() =>
      expect(panel?.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'stopped',
      }),
    );
  } finally {
    preview.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('does not open when the workspace is untrusted', () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  new SimulatorPreview().open();
  expect(vscode.window.createWebviewPanel).not.toHaveBeenCalled();
});
