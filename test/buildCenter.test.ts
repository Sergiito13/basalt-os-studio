import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { BuildCenter } from '../src/build/buildCenter';
import type { planBuild } from '../src/build/buildPlan';
import { FirmwareArchive } from '../src/build/firmwareArchive';
import { FirmwareHistory } from '../src/build/firmwareHistory';
import { budget, image } from './support/firmware';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
let root: string;
let center: BuildCenter;
let execution: vscode.TaskExecution | undefined;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'studio-center-fixture-'));
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
  ]);
  vi.mocked(vscode.tasks.executeTask).mockImplementation((task) => {
    execution = { task, terminate: vi.fn() };
    return Promise.resolve(execution);
  });
  execution = undefined;
  center = new BuildCenter(vi.fn(), () => false);
});
afterEach(async () => {
  if (execution)
    vi.mocked(vscode.tasks.onDidEndTask).mock.calls.at(-1)?.[0]({ execution });
  await vi.waitFor(() =>
    expect(center.records().filter((r) => r.status === 'running')).toHaveLength(
      0,
    ),
  );
  center.dispose();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  await rm(root, { recursive: true, force: true });
});

function completed(code: number | undefined) {
  if (!execution) throw new Error('Expected task');
  vi.mocked(vscode.tasks.onDidEndTaskProcess).mock.calls[0]?.[0]({
    execution,
    exitCode: code,
  });
}

it('records real exit status and JUnit counts, not a launch success', async () => {
  await center.host('hostTests');
  expect(center.records()[0]?.status).toBe('running');
  await center.host('hostBuild');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  const process = execution?.task.execution;
  if (!(process instanceof vscode.ProcessExecution))
    throw new Error('Expected fixed process');
  const output = process.args.at(-1);
  if (!output) throw new Error('Expected report path');
  await writeFile(
    output,
    '<testsuite tests="2" failures="1" skipped="0" disabled="0">',
  );
  completed(1);
  await vi.waitFor(() =>
    expect(center.records()[0]).toMatchObject({
      status: 'failed',
      exitCode: 1,
      tests: { tests: 2, failed: 1, skipped: 0, disabled: 0 },
    }),
  );
});

it('does not claim pass for cancellation before process starts', async () => {
  await center.host('hostBuild');
  if (!execution) throw new Error('Expected task');
  vi.mocked(vscode.tasks.onDidEndTask).mock.calls[0]?.[0]({ execution });
  await vi.waitFor(() =>
    expect(center.records()[0]).toMatchObject({ status: 'cancelled' }),
  );
  expect(center.records()[0]?.exitCode).toBeUndefined();
});

it('shows actual partition budget from a completed firmware task fixture', async () => {
  center.dispose();
  const result = await mkdtemp(
    join(await realpath(tmpdir()), 'basalt-studio-result-'),
  );
  const planner = vi.fn<typeof planBuild>().mockResolvedValue({
    kind: 'ready',
    command: 'docker',
    args: [],
    cwd: root,
    label: 'fixture',
    result,
  });
  const history = new FirmwareHistory();
  center = new BuildCenter(
    vi.fn(),
    () => false,
    planner,
    () => Promise.resolve('diagnostics'),
    history,
  );
  // Re-registering the center replaces the listeners in this fixture.
  await center.firmware();
  await writeFile(
    join(result, 'metrics.txt'),
    'Factory app: 985904 / 1048576 bytes, free 62672 bytes (5.98%); minimum 32768 bytes',
  );
  await writeFile(
    join(result, 'config-evidence.txt'),
    'CONFIG_BASALT_SD_SMOKE=n\nCONFIG_BASALT_BATTERY_MV=y\nCONFIG_PRIVATE="ignored"',
  );
  if (!execution) throw new Error('Expected task');
  vi.mocked(vscode.tasks.onDidEndTaskProcess).mock.calls.at(-1)?.[0]({
    execution,
    exitCode: 0,
  });
  await vi.waitFor(() =>
    expect(center.records()[0]).toMatchObject({
      operation: 'diagnostics',
      status: 'passed',
      exitCode: 0,
      firmware: {
        image: 985904,
        capacity: 1048576,
        remaining: 62672,
        minimum: 32768,
      },
    }),
  );
  const project = vscode.Uri.file(root).toString();
  expect(history.list(project, 'diagnostics')).toMatchObject([
    {
      status: 'passed',
      firmware: { remaining: 62672 },
      config: { CONFIG_BASALT_SD_SMOKE: 'n', CONFIG_BASALT_BATTERY_MV: 'y' },
    },
  ]);
  vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce(undefined);
  await center.clearHistory();
  expect(history.list(project, 'diagnostics')).toHaveLength(1);
  // VS Code returns the chosen button label; the mock emulates the actual modal.
  vi.mocked(vscode.window.showWarningMessage).mockResolvedValueOnce({
    title: 'Clear',
  });
  await center.clearHistory();
  expect(history.list(project, 'diagnostics')).toHaveLength(0);
});

it('records local toolchain unavailability without executing a task', async () => {
  center.dispose();
  const planner = vi.fn<typeof planBuild>().mockResolvedValue({
    kind: 'unavailable',
    reason: 'Cached image unavailable',
  });
  center = new BuildCenter(
    vi.fn(),
    () => false,
    planner,
    () => Promise.resolve('interactive'),
  );
  await center.firmware();
  expect(center.records()[0]).toMatchObject({
    operation: 'interactive',
    status: 'unavailable',
    reason: 'Cached image unavailable',
  });
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});

it('blocks commands in untrusted workspaces and while the preview owns the project', async () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  await center.host('hostBuild');
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
  center.dispose();
  center = new BuildCenter(vi.fn(), () => true);
  await center.host('hostBuild');
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  expect(vscode.window.showWarningMessage).toHaveBeenCalled();
});

it('cancels only the selected firmware task, without reporting the terminated exit as failure', async () => {
  center.dispose();
  const planner = vi.fn<typeof planBuild>().mockResolvedValue({
    kind: 'ready',
    command: 'docker',
    args: [],
    cwd: root,
    label: 'fixture',
  });
  center = new BuildCenter(
    vi.fn(),
    () => false,
    planner,
    () => Promise.resolve('smoke'),
  );
  await center.firmware();
  if (!execution) throw new Error('Expected task');
  const terminate = vi.spyOn(execution, 'terminate');
  await center.cancelFirmware();
  if (!execution) throw new Error('Expected task');
  expect(terminate).toHaveBeenCalledTimes(1);
  if (!execution) throw new Error('Expected task');
  vi.mocked(vscode.tasks.onDidEndTaskProcess).mock.calls.at(-1)?.[0]({
    execution,
    exitCode: 1,
  });
  await vi.waitFor(() => expect(center.records()[0]?.status).toBe('cancelled'));
});

it('archives only a successful verified application before the temporary result is removed', async () => {
  center.dispose();
  const archive = new FirmwareArchive(join(root, 'storage'));
  const binary = image();
  const metrics = budget(binary);
  const project = vscode.Uri.file(root).toString();
  let report = '';
  const planner = vi.fn<typeof planBuild>().mockImplementation(async () => {
    report = await mkdtemp(
      join(await realpath(tmpdir()), 'basalt-studio-result-'),
    );
    return {
      kind: 'ready',
      command: 'docker',
      args: [],
      cwd: root,
      label: 'fixture',
      result: report,
    };
  });
  const provenance = { commit: 'a'.repeat(40), clean: true };
  const observe = vi.fn(() => Promise.resolve(provenance));
  center = new BuildCenter(
    vi.fn(),
    () => false,
    planner,
    () => Promise.resolve('interactive'),
    new FirmwareHistory(),
    archive,
    observe,
  );
  async function complete(code: number) {
    await center.firmware();
    if (!report || !execution) throw new Error('Expected actual build run');
    await writeFile(join(report, 'application.bin'), binary);
    const pct = ((100 * metrics.remaining) / metrics.capacity).toFixed(2);
    await writeFile(
      join(report, 'metrics.txt'),
      'Factory app: ' +
        metrics.image +
        ' / ' +
        metrics.capacity +
        ' bytes, free ' +
        metrics.remaining +
        ' bytes (' +
        pct +
        '%); minimum ' +
        metrics.minimum +
        ' bytes',
    );
    vi.mocked(vscode.tasks.onDidEndTaskProcess).mock.calls.at(-1)?.[0]({
      execution,
      exitCode: code,
    });
    await vi.waitFor(() =>
      expect(center.records()[0]?.status).toBe(
        code === 0 ? 'passed' : 'failed',
      ),
    );
    await vi.waitFor(async () => {
      const { access } = await import('node:fs/promises');
      await expect(access(report)).rejects.toThrow();
    });
  }
  await complete(0);
  expect((await archive.list(project)).entries).toMatchObject([
    {
      profile: 'interactive',
      commit: provenance.commit,
      source: 'clean-at-boundaries',
      version: 'synthetic-1',
    },
  ]);
  expect(observe).toHaveBeenCalledTimes(2);
  await complete(1);
  expect((await archive.list(project)).entries).toHaveLength(1);
  expect(observe).toHaveBeenCalledTimes(3);
});

it('retains the build reservation when cancelling a launching task and termination throws', async () => {
  center.dispose();
  const planner = vi.fn<typeof planBuild>().mockResolvedValue({
    kind: 'ready',
    command: 'docker',
    args: [],
    cwd: root,
    label: 'fixture',
  });
  center = new BuildCenter(
    vi.fn(),
    () => false,
    planner,
    () => Promise.resolve('smoke'),
  );
  let deliver: (value: vscode.TaskExecution) => void = () => {};
  vi.mocked(vscode.tasks.executeTask).mockImplementation((task) => {
    execution = {
      task,
      terminate: vi.fn(() => {
        throw new Error('fixture termination failure');
      }),
    };
    return new Promise((resolve) => {
      deliver = resolve;
    });
  });
  const starting = center.firmware();
  await vi.waitFor(() =>
    expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1),
  );
  await center.cancelFirmware();
  if (!execution) throw new Error('Expected task');
  deliver(execution);
  await starting;
  expect(center.records()[0]?.status).toBe('running');
  await center.host('hostBuild');
  expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  vi.mocked(vscode.tasks.onDidEndTaskProcess).mock.calls.at(-1)?.[0]({
    execution,
    exitCode: 1,
  });
  await vi.waitFor(() => expect(center.records()[0]?.status).toBe('cancelled'));
});
