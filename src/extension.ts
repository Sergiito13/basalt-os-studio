import * as vscode from 'vscode';

import { studioIds } from './core/studioIds';
import { registerSimulatorCommands } from './simulator/simulatorCommands';
import { ProjectTree } from './views/projectTree';
import { readLocalMarker } from './workspace/localMarkers';
import { detectProject } from './workspace/projectDetection';

export function activate(
  context: Pick<vscode.ExtensionContext, 'subscriptions'>,
): void {
  if (!vscode.workspace.isTrusted) return;
  const tree = new ProjectTree(
    () => vscode.workspace.workspaceFolders ?? [],
    (root) => detectProject((marker) => readLocalMarker(root, marker)),
  );
  context.subscriptions.push(
    tree,
    vscode.window.createTreeView(studioIds.projects, {
      treeDataProvider: tree,
    }),
    vscode.commands.registerCommand(studioIds.refresh, () => tree.refresh()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => tree.refresh()),
    ...registerSimulatorCommands(),
  );
}
