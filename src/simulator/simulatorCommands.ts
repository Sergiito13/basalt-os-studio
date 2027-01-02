import { randomUUID } from 'node:crypto';
import { realpath } from 'node:fs/promises';

import * as vscode from 'vscode';

import { buildTaskType } from '../core/buildTypes';
import { studioIds } from '../core/studioIds';
import { readLocalMarker } from '../workspace/localMarkers';
import { detectProject } from '../workspace/projectDetection';
import {
  planSimulator,
  type SimulatorOperation,
  type SimulatorPlan,
} from './desktopSimulator';

export async function recognized(
  folder: vscode.WorkspaceFolder,
): Promise<boolean> {
  if (folder.uri.scheme !== 'file') return false;
  return (
    (await detectProject((marker) =>
      readLocalMarker(folder.uri.fsPath, marker),
    )) === 'recognized'
  );
}

export async function selectProject(): Promise<
  vscode.WorkspaceFolder | undefined
> {
  const folders = (vscode.workspace.workspaceFolders ?? []).filter(
    (folder) => folder.uri.scheme === 'file',
  );
  const results = await Promise.all(folders.map(recognized));
  const options = folders.filter((_folder, index) => results[index]);
  if (!options.length) {
    void vscode.window.showWarningMessage(
      'Open a recognized local BasaltOS project first.',
    );
    return undefined;
  }
  if (options.length === 1) return options[0];
  const selection = await vscode.window.showQuickPick(
    options.map((folder) => ({
      label: folder.name,
      description: folder.uri.fsPath,
      folder,
    })),
    { placeHolder: 'Choose a BasaltOS project' },
  );
  return selection?.folder;
}

export function stillOpen(folder: vscode.WorkspaceFolder): boolean {
  return (
    vscode.workspace.isTrusted &&
    (vscode.workspace.workspaceFolders ?? []).some(
      (current) => current.uri.toString() === folder.uri.toString(),
    )
  );
}

function explainUnavailable(
  plan: Exclude<SimulatorPlan, { kind: 'ready' }>,
): string {
  if (plan.kind === 'missing')
    return 'Simulator not built. Run Configure desktop simulator, then Build desktop simulator.';
  if (plan.kind === 'unsupported')
    return 'Desktop simulator is unavailable on this platform.';
  return 'Simulator path is unavailable or not a regular local executable.';
}

const taskType = 'basaltStudioSimulator';
const pending = new Map<string, symbol>();

export type ProjectReservation = {
  key: string;
  matches(path: string): boolean;
  release(): void;
};

function canonicalKey(path: string): string {
  return process.platform === 'win32' ? path.toLowerCase() : path;
}

/** A unique ownership token remains held until the owner observes completion. */
export async function reserveProject(
  folder: vscode.WorkspaceFolder,
): Promise<ProjectReservation | undefined> {
  if (!stillOpen(folder) || folder.uri.scheme !== 'file') return undefined;
  let key: string;
  try {
    const path = await realpath(folder.uri.fsPath);
    key = canonicalKey(path);
  } catch {
    return undefined;
  }
  if (
    !stillOpen(folder) ||
    pending.has(key) ||
    vscode.tasks.taskExecutions.some(
      ({ task }) =>
        (task.definition.type === taskType ||
          task.definition.type === buildTaskType) &&
        (task.definition.projectKey === key ||
          task.definition.project === folder.uri.toString()),
    )
  )
    return undefined;
  const owner = Symbol('project reservation');
  pending.set(key, owner);
  return {
    key,
    matches: (path) => canonicalKey(path) === key,
    release: () => {
      if (pending.get(key) === owner) pending.delete(key);
    },
  };
}
export async function perform(
  operation: SimulatorOperation,
  previewActive: (folder: vscode.WorkspaceFolder) => boolean = () => false,
): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = await selectProject();
  if (!folder || !stillOpen(folder) || !(await recognized(folder))) return;
  if (previewActive(folder)) {
    void vscode.window.showWarningMessage(
      'A BasaltOS Studio simulator task is already running for this project.',
    );
    return;
  }
  const lease = await reserveProject(folder);
  if (!lease) {
    void vscode.window.showWarningMessage(
      'A BasaltOS Studio simulator task is already running for this project.',
    );
    return;
  }
  try {
    await runReserved(folder, operation, lease);
  } catch {
    lease.release();
    void vscode.window.showErrorMessage(
      'Could not prepare the local simulator task.',
    );
  }
}

async function runReserved(
  folder: vscode.WorkspaceFolder,
  operation: SimulatorOperation,
  lease: ProjectReservation,
): Promise<void> {
  const plan = await planSimulator(
    folder.uri.fsPath,
    process.platform,
    operation,
  );
  if (!stillOpen(folder) || plan.kind !== 'ready' || !lease.matches(plan.cwd)) {
    lease.release();
    if (plan.kind !== 'ready')
      void vscode.window.showWarningMessage(explainUnavailable(plan));
    return;
  }
  await executeReserved(folder, operation, lease, plan);
}
async function executeReserved(
  folder: vscode.WorkspaceFolder,
  operation: SimulatorOperation,
  lease: ProjectReservation,
  plan: Extract<SimulatorPlan, { kind: 'ready' }>,
): Promise<void> {
  const run = randomUUID();
  let listener: vscode.Disposable | undefined;
  try {
    const task = new vscode.Task(
      {
        type: taskType,
        project: folder.uri.toString(),
        projectKey: lease.key,
        operation,
        run,
      },
      folder,
      plan.label,
      'BasaltOS Studio',
      new vscode.ProcessExecution(plan.command, plan.args, { cwd: plan.cwd }),
    );
    listener = vscode.tasks.onDidEndTask(({ execution }) => {
      if (
        execution.task.definition.type === taskType &&
        execution.task.definition.run === run
      ) {
        listener?.dispose();
        lease.release();
      }
    });
    await vscode.tasks.executeTask(task);
  } catch {
    lease.release();
    listener?.dispose();
    void vscode.window.showErrorMessage(
      'Could not start the simulator task. Check CMake and Ninja on PATH and the local build.',
    );
  }
}

/** Only user-invoked commands launch anything; VS Code owns task lifecycle. */
export function registerSimulatorCommands(
  previewActive?: (folder: vscode.WorkspaceFolder) => boolean,
): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(studioIds.configureSimulator, () =>
      perform('configure', previewActive),
    ),
    vscode.commands.registerCommand(studioIds.buildSimulator, () =>
      perform('build', previewActive),
    ),
    vscode.commands.registerCommand(studioIds.buildBridge, () =>
      perform('buildBridge', previewActive),
    ),
    vscode.commands.registerCommand(studioIds.launchSimulator, () =>
      perform('launch', previewActive),
    ),
  ];
}
