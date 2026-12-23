import * as vscode from 'vscode';

import { BuildCenter } from './build/buildCenter';
import { AppearancePreference, appearanceStorageKey } from './core/appearance';
import { studioIds } from './core/studioIds';
import { registerSimulatorCommands } from './simulator/simulatorCommands';
import { ProjectTree } from './views/projectTree';
import { SimulatorPreview } from './views/simulatorPreview';
import { readLocalMarker } from './workspace/localMarkers';
import { detectProject } from './workspace/projectDetection';

export function activate(
  context: Pick<vscode.ExtensionContext, 'subscriptions'> & {
    globalState: {
      get(key: string): unknown;
      update(key: string, value: unknown): PromiseLike<void>;
    };
  },
): void {
  if (!vscode.workspace.isTrusted) return;
  const tree = new ProjectTree(
    () => vscode.workspace.workspaceFolders ?? [],
    (root) => detectProject((marker) => readLocalMarker(root, marker)),
    () => center.records(),
  );
  const preference = new AppearancePreference(
    () => context.globalState.get(appearanceStorageKey),
    (value) => context.globalState.update(appearanceStorageKey, value),
  );
  const preview = new SimulatorPreview(preference);
  const center = new BuildCenter(
    () => tree.refresh(),
    (folder) => preview.usesProject(folder),
  );
  context.subscriptions.push(
    tree,
    vscode.window.createTreeView(studioIds.projects, {
      treeDataProvider: tree,
    }),
    vscode.commands.registerCommand(studioIds.refresh, () => tree.refresh()),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      tree.refresh();
      preview.workspaceChanged();
      center.workspaceChanged();
    }),
    ...registerSimulatorCommands((folder) => preview.usesProject(folder)),
    center,
    ...center.commands(),
    preview,
    vscode.commands.registerCommand(studioIds.previewSimulator, () =>
      preview.open(),
    ),
  );
}
