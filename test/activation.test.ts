import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { appearanceStorageKey } from '../src/core/appearance';
import { studioIds } from '../src/core/studioIds';
import { activate } from '../src/extension';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('registers the sidebar, refresh command and folder changes for disposal', async () => {
  const context = {
    subscriptions: [],
    globalState: {
      get: vi.fn(() => 'zero'),
      update: vi.fn(() => Promise.resolve()),
    },
  };
  activate(context);
  expect(vi.mocked(vscode.window.createTreeView).mock.calls[0]?.[0]).toBe(
    studioIds.projects,
  );
  expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
    studioIds.refresh,
    expect.any(Function),
  );
  expect(vscode.workspace.onDidChangeWorkspaceFolders).toHaveBeenCalledTimes(1);
  expect(context.subscriptions).toHaveLength(37);
  expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
    studioIds.flashLab,
    expect.any(Function),
  );
  expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
    studioIds.diagnosticReport,
    expect.any(Function),
  );

  const refresh = vi.mocked(vscode.commands.registerCommand).mock.calls[0]?.[1];
  const changed = vi.mocked(vscode.workspace.onDidChangeWorkspaceFolders).mock
    .calls[0]?.[0];
  expect(refresh).toBeDefined();
  expect(changed).toBeDefined();
  void refresh?.();
  changed?.({ added: [], removed: [] });
  const provider = vi.mocked(vscode.window.createTreeView).mock.calls[0]?.[1]
    .treeDataProvider;
  expect(await provider?.getChildren()).toEqual([]);
});
it('loads and saves appearance using the extension global Memento', async () => {
  const context = {
    subscriptions: [],
    globalState: {
      get: vi.fn(() => 'zero'),
      update: vi.fn(() => Promise.resolve()),
    },
  };
  activate(context);
  expect(context.globalState.get).toHaveBeenCalledWith(appearanceStorageKey);
  const preview = vi
    .mocked(vscode.commands.registerCommand)
    .mock.calls.find(([id]) => id === studioIds.previewSimulator)?.[1];
  void preview?.();
  const panel = createdPanels[0];
  expect(panel?.webview.html).toContain('data-appearance="zero"');
  panel?.message({ type: 'appearance', appearance: 'classic' });
  await vi.waitFor(() =>
    expect(context.globalState.update).toHaveBeenCalledWith(
      appearanceStorageKey,
      'classic',
    ),
  );
  panel?.dispose();
});
it('does not register anything in an untrusted workspace', () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  const context = {
    subscriptions: [],
    globalState: { get: vi.fn(), update: vi.fn(() => Promise.resolve()) },
  };
  activate(context);
  expect(context.subscriptions).toHaveLength(0);
  expect(vscode.window.createTreeView).not.toHaveBeenCalled();
});
