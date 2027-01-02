import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { perform, reserveProject } from '../src/simulator/simulatorCommands';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

function lastExecution(): vscode.ProcessExecution {
  const task = vi.mocked(vscode.tasks.executeTask).mock.calls.at(-1)?.[0];
  const execution = task?.execution;
  if (!(execution instanceof vscode.ProcessExecution))
    throw new Error('Expected process execution');
  return execution;
}
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'basalt-command-'));
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
  ]);
});
afterEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  await rm(root, { recursive: true, force: true });
});

it('rejects untrusted workspaces and does not execute tasks', async () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  await perform('configure');
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});
it('does not execute a non-Basalt workspace', async () => {
  await writeFile(join(root, 'CMakeLists.txt'), 'project(Other)');
  await perform('build');
  expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
    expect.stringContaining('recognized local'),
  );
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});
it('runs an explicitly requested configure with a ProcessExecution and fixed arguments', async () => {
  await perform('configure');
  const execution = lastExecution();
  expect(execution.process).toBe('cmake');
  expect(execution.args).toEqual(['--preset', 'desktop-debug']);
});
it('does not try to launch a missing simulator', async () => {
  await perform('launch');
  expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
    expect.stringContaining('Simulator not built'),
  );
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});
it('starts only the fixed expected Windows artifact when it is present', async () => {
  const d = join(root, 'build', 'desktop-debug', 'simulator');
  await mkdir(d, { recursive: true });
  if (process.platform === 'win32') {
    await writeFile(join(d, 'basalt_preview.exe'), 'fixture never executed');
    await perform('launch');
    expect(lastExecution().process).toContain('basalt_preview.exe');
    expect(lastExecution().args).toEqual([]);
  } else {
    await writeFile(join(d, 'basalt_simulator'), 'fixture never executed', {
      mode: 0o755,
    });
    await perform('launch');
    expect(lastExecution().process).toContain('basalt_simulator');
    expect(lastExecution().args).toEqual([]);
  }
});
it('blocks rebuilding while an embedded session owns the project', async () => {
  await perform('buildBridge', () => true);
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  await perform('buildBridge');
  expect(lastExecution().args).toContain('basalt_studio_bridge');
});
it('shows launch failures without retrying commands', async () => {
  vi.mocked(vscode.tasks.executeTask).mockRejectedValueOnce(
    new Error('fixture'),
  );
  await perform('build');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  expect(vscode.window.showErrorMessage).toHaveBeenCalledWith(
    expect.stringContaining('Could not start'),
  );
});
it('cancels selection when multiple recognized folders are open', async () => {
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    { name: 'fixture2', uri: vscode.Uri.file(root), index: 1 },
  ]);
  await perform('build');
  expect(vscode.window.showQuickPick).toHaveBeenCalled();
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});

it('prevents a second Studio task for the same project', async () => {
  const folder = vscode.workspace.workspaceFolders?.[0];
  if (!folder) throw new Error('Expected fixture workspace');
  const task = new vscode.Task(
    {
      type: 'basaltStudioSimulator',
      project: folder.uri.toString(),
      operation: 'build',
    },
    folder,
    'fixture',
    'BasaltOS Studio',
    new vscode.ProcessExecution('cmake', ['--version']),
  );
  vi.spyOn(vscode.tasks, 'taskExecutions', 'get').mockReturnValue([
    { task, terminate: vi.fn() },
  ]);
  await perform('build');
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
    expect.stringContaining('already running'),
  );
});

it('keeps task ownership after executeTask returns until its matching end event', async () => {
  await perform('buildBridge');
  const task = vi.mocked(vscode.tasks.executeTask).mock.calls[0]?.[0];
  if (!task) throw new Error('No fixture task');
  await perform('configure');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  const notify = vi.mocked(vscode.tasks.onDidEndTask).mock.calls[0]?.[0];
  notify?.({
    execution: {
      task: { ...task, definition: { ...task.definition, run: 'not-ours' } },
      terminate: vi.fn(),
    },
  });
  await perform('configure');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  notify?.({ execution: { task, terminate: vi.fn() } });
  await perform('configure');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(2);
});

it('makes canonical aliases mutually exclusive and never releases a newer ownership token', async () => {
  const alias = join(root, 'alias');
  await symlink(root, alias, process.platform === 'win32' ? 'junction' : 'dir');
  const folder = { name: 'fixture', uri: vscode.Uri.file(root), index: 0 };
  const other = { name: 'alias', uri: vscode.Uri.file(alias), index: 1 };
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    folder,
    other,
  ]);
  const lease = await reserveProject(folder);
  expect(lease).toBeDefined();
  expect(await reserveProject(other)).toBeUndefined();
  lease?.release();
  const next = await reserveProject(other);
  expect(next).toBeDefined();
  lease?.release();
  expect(await reserveProject(folder)).toBeUndefined();
  next?.release();
  (await reserveProject(folder))?.release();
});
