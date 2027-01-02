import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareHistory } from '../src/build/firmwareHistory';
import { PhysicalRun } from '../src/physical/checklist';
import { PhysicalLab } from '../src/views/physicalLab';
import { physicalLabHtml, stateMessage } from '../src/views/physicalLabHtml';
import { physicalLabScript } from '../src/views/physicalLabScript';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

async function fixture(root: string) {
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
  ]);
}

it('opens an interactive trusted panel only explicitly; records valid choices and exports a real new local file', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-physical-panel-'));
  const lab = new PhysicalLab(new FirmwareHistory(), () =>
    Promise.resolve('interactive'),
  );
  try {
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
    await lab.open();
    expect(createdPanels).toHaveLength(0);
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
    await fixture(root);
    await lab.open();
    await lab.open();
    expect(createdPanels).toHaveLength(1);
    const panel = createdPanels[0];
    if (!panel) throw new Error('Expected physical lab panel');
    expect(panel.webview.html).toContain('Physical validation');
    expect(panel.webview.html).toContain('Pending: 15');
    expect(panel.webview.html).toContain('Simulation only: 0');
    expect(panel.webview.html).toContain(
      "default-src 'none'; script-src 'nonce-",
    );
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      'basaltStudio.physicalLab',
      'Cardputer ADV physical validation',
      vscode.ViewColumn.One,
      { enableScripts: true, localResourceRoots: [] },
    );
    panel.message({
      type: 'record',
      check: 'display',
      observation: 'physical-pass',
      note: 'SECRET',
    });
    expect(panel.webview.postMessage).not.toHaveBeenCalled();
    panel.message({ type: 'ready' });
    await vi.waitFor(() =>
      expect(
        JSON.stringify(panel.webview.postMessage.mock.calls.at(-1)),
      ).toContain('Pending: 15'),
    );
    panel.message({
      type: 'record',
      check: 'display',
      observation: 'simulated',
    });
    await vi.waitFor(() =>
      expect(
        JSON.stringify(panel.webview.postMessage.mock.calls.at(-1)),
      ).toContain('Simulation only: 1'),
    );
    panel.message({
      type: 'record',
      check: 'keyboard',
      observation: 'physical-fail-1',
    });
    await vi.waitFor(() =>
      expect(
        JSON.stringify(panel.webview.postMessage.mock.calls.at(-1)),
      ).toContain('Physical fail (manual): 1'),
    );
    const path = join(root, 'physical.txt');
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(path),
    );
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showInformationMessage).toHaveBeenCalledWith(
        'Physical validation report saved locally.',
      ),
    );
    expect(await readFile(path, 'utf8')).toContain('Physical fail (manual): 1');
    expect(await readFile(path, 'utf8')).toContain('Physical pass (manual): 0');
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
    );
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    lab.workspaceChanged();
    expect(panel.dispose).toHaveBeenCalled();
    await lab.open();
    expect(createdPanels[1]?.webview.html).toContain('Pending: 15');
  } finally {
    lab.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('requires confirmed reset, ignores stale/remote exports and rejects closed workspace', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-physical-reset-'));
  const save = vi.fn().mockResolvedValue(true);
  const lab = new PhysicalLab(
    new FirmwareHistory(),
    () => Promise.resolve('smoke'),
    save,
  );
  try {
    await fixture(root);
    await lab.open();
    const panel = createdPanels[0];
    if (!panel) throw new Error('Expected panel');
    panel.message({
      type: 'record',
      check: 'battery',
      observation: 'no-board',
    });
    await vi.waitFor(() =>
      expect(
        JSON.stringify(panel.webview.postMessage.mock.calls.at(-1)),
      ).toContain('Unavailable: 1'),
    );
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce(
      undefined,
    );
    panel.message({ type: 'reset' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
    );
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledTimes(2),
    );
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce({
      title: 'Reset checklist',
    });
    panel.message({ type: 'reset' });
    await vi.waitFor(() =>
      expect(
        JSON.stringify(panel.webview.postMessage.mock.calls.at(-1)),
      ).toContain('Pending: 15'),
    );
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValueOnce(
      vscode.Uri.parse('remote:/report.txt'),
    );
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalledTimes(3),
    );
    expect(save).not.toHaveBeenCalled();
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValueOnce(undefined);
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showSaveDialog).toHaveBeenCalledTimes(2),
    );
    expect(save).not.toHaveBeenCalled();
    lab.dispose();
    panel.message({
      type: 'record',
      check: 'battery',
      observation: 'physical-pass',
    });
    expect(save).not.toHaveBeenCalled();
  } finally {
    lab.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('uses actual webview script for explicit Record, reset and export and text-only rendering of state', () => {
  const handlers = new Map<string, () => void>();
  const button = (name: string) => ({
    addEventListener: (_event: string, handler: () => void) =>
      handlers.set(name, handler),
  });
  const select = { value: 'simulated' };
  const status = { textContent: '', dataset: { status: '' } };
  const evidence = { textContent: '' };
  const summary = { textContent: '' };
  const card = {
    dataset: { check: 'display' },
    querySelector: (name: string) =>
      name === 'select'
        ? select
        : name === 'button'
          ? button('record')
          : name === '.status'
            ? status
            : evidence,
  };
  const postMessage = vi.fn();
  let incoming: ((event: { data: unknown }) => void) | undefined;
  runInNewContext(physicalLabScript, {
    acquireVsCodeApi: () => ({ postMessage }),
    document: {
      querySelectorAll: () => [card],
      getElementById: (id: string) => (id === 'summary' ? summary : button(id)),
    },
    window: {
      addEventListener: (_event: string, fn: typeof incoming) => {
        incoming = fn;
      },
    },
  });
  expect(postMessage).toHaveBeenCalledWith({ type: 'ready' });
  handlers.get('record')?.();
  expect(postMessage).toHaveBeenLastCalledWith({
    type: 'record',
    check: 'display',
    observation: 'simulated',
  });
  handlers.get('reset')?.();
  expect(postMessage).toHaveBeenLastCalledWith({ type: 'reset' });
  handlers.get('export')?.();
  expect(postMessage).toHaveBeenLastCalledWith({ type: 'export' });
  const model = new PhysicalRun('interactive');
  model.record('display', 'simulated');
  incoming?.({ data: stateMessage(model) });
  expect(status.textContent).toBe('Simulation only');
  expect(status.dataset.status).toBe('simulated');
  expect(evidence.textContent).toContain('no physical evidence');
  expect(summary.textContent).toContain('Physical pass (manual): 0');
  expect(physicalLabHtml('nonce"<', model)).toContain('nonce&quot;&lt;');
});
