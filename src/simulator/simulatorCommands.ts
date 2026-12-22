import * as vscode from 'vscode';

import { studioIds } from '../core/studioIds';
import { readLocalMarker } from '../workspace/localMarkers';
import { detectProject } from '../workspace/projectDetection';
import {
  planSimulator,
  type SimulatorOperation,
  type SimulatorPlan,
} from './desktopSimulator';

async function recognized(folder: vscode.WorkspaceFolder): Promise<boolean> {
  if (folder.uri.scheme !== 'file') return false;
  return (
    (await detectProject((marker) =>
      readLocalMarker(folder.uri.fsPath, marker),
    )) === 'recognized'
  );
}

async function selectProject(): Promise<vscode.WorkspaceFolder | undefined> {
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

function stillOpen(folder: vscode.WorkspaceFolder): boolean {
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
const pending = new Set<string>();

function busy(folder: vscode.WorkspaceFolder): boolean {
  return (
    pending.has(folder.uri.toString()) ||
    vscode.tasks.taskExecutions.some(
      ({ task }) =>
        task.definition.type === taskType &&
        task.definition.project === folder.uri.toString(),
    )
  );
}

export async function perform(operation: SimulatorOperation): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = await selectProject();
  if (!folder || !stillOpen(folder) || !(await recognized(folder))) return;
  const plan = await planSimulator(
    folder.uri.fsPath,
    process.platform,
    operation,
  );
  if (!stillOpen(folder)) return;
  if (plan.kind !== 'ready') {
    void vscode.window.showWarningMessage(explainUnavailable(plan));
    return;
  }
  if (busy(folder)) {
    void vscode.window.showWarningMessage(
      'A BasaltOS Studio simulator task is already running for this project.',
    );
    return;
  }
  const task = new vscode.Task(
    { type: taskType, project: folder.uri.toString(), operation },
    folder,
    plan.label,
    'BasaltOS Studio',
    new vscode.ProcessExecution(plan.command, plan.args, { cwd: plan.cwd }),
  );
  pending.add(folder.uri.toString());
  try {
    await vscode.tasks.executeTask(task);
  } catch {
    void vscode.window.showErrorMessage(
      'Could not start the simulator task. Check CMake and Ninja on PATH and the local build.',
    );
  } finally {
    pending.delete(folder.uri.toString());
  }
}

/** Only user-invoked commands launch anything; VS Code owns task lifecycle. */
export function registerSimulatorCommands(): vscode.Disposable[] {
  return [
    vscode.commands.registerCommand(studioIds.configureSimulator, () =>
      perform('configure'),
    ),
    vscode.commands.registerCommand(studioIds.buildSimulator, () =>
      perform('build'),
    ),
    vscode.commands.registerCommand(studioIds.launchSimulator, () =>
      perform('launch'),
    ),
  ];
}
