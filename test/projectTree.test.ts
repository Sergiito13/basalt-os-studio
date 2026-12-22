import { expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { ProjectTree } from '../src/views/projectTree';
import type { ProjectStatus } from '../src/workspace/projectDetection';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

it('returns empty children when no folder is open', async () => {
  const detect = vi.fn();
  const tree = new ProjectTree(() => [], detect);
  expect(await tree.getChildren()).toEqual([]);
  expect(detect).not.toHaveBeenCalled();
  tree.refresh();
  tree.dispose();
});
it('recognizes independent local folders, ignores nonlocal ones and provides leaf items', async () => {
  const folders = [
    { name: 'basalt', uri: vscode.Uri.file('/fixture/basalt'), index: 0 },
    { name: 'other', uri: vscode.Uri.file('/fixture/other'), index: 1 },
    { name: 'remote', uri: vscode.Uri.parse('remote:/fixture'), index: 2 },
  ];
  const detect = vi
    .fn<(root: string) => Promise<ProjectStatus>>()
    .mockResolvedValueOnce('recognized')
    .mockResolvedValueOnce('notBasalt');
  const tree = new ProjectTree(() => folders, detect);
  const children = await tree.getChildren();
  expect(children.map((item) => item.description)).toEqual([
    'BasaltOS project',
    'Not a BasaltOS project',
    'Local folders only',
  ]);
  expect(detect).toHaveBeenCalledTimes(2);
  const first = children[0];
  expect(first).toBeDefined();
  if (!first) throw new Error('Expected first project');
  expect(tree.getTreeItem(first)).toBe(first);
  expect(await tree.getChildren(first)).toEqual([]);
  tree.dispose();
});
