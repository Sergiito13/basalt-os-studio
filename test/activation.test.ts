import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { studioIds } from '../src/core/studioIds';
import { activate } from '../src/extension';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it('registers the sidebar, refresh command and folder changes for disposal', async () => {
  const context = { subscriptions: [] };
  activate(context);
  expect(vi.mocked(vscode.window.createTreeView).mock.calls[0]?.[0]).toBe(
    studioIds.projects,
  );
  expect(vscode.commands.registerCommand).toHaveBeenCalledWith(
    studioIds.refresh,
    expect.any(Function),
  );
  expect(vscode.workspace.onDidChangeWorkspaceFolders).toHaveBeenCalledTimes(1);
  expect(context.subscriptions).toHaveLength(10);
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
it('does not register anything in an untrusted workspace', () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  const context = { subscriptions: [] };
  activate(context);
  expect(context.subscriptions).toHaveLength(0);
  expect(vscode.window.createTreeView).not.toHaveBeenCalled();
});
