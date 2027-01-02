import { join } from 'node:path';

import * as vscode from 'vscode';

import { BuildCenter } from './build/buildCenter';
import { FirmwareArchive } from './build/firmwareArchive';
import {
  checkoutKey,
  FirmwareHistory,
  type HistoryStorage,
} from './build/firmwareHistory';
import { AppearancePreference, appearanceStorageKey } from './core/appearance';
import { firmwareProfiles } from './core/buildTypes';
import { studioIds } from './core/studioIds';
import { LocalFlashArchive } from './physical/flashArchive';
import { FlashLab } from './physical/flashLab';
import { SerialMonitor } from './serial/serialMonitor';
import { registerSimulatorCommands } from './simulator/simulatorCommands';
import { openAdvPinMap } from './views/advPinMapPanel';
import { DiagnosticReportPanel } from './views/diagnosticReportPanel';
import { openEspIdfInspector } from './views/espIdfInspector';
import { FirmwareManager } from './views/firmwareManager';
import { openMemoryAnalyzer } from './views/memoryAnalyzer';
import { PhysicalLab } from './views/physicalLab';
import { ProjectTree } from './views/projectTree';
import { openRecovery } from './views/recoveryManager';
import { SetupWizard } from './views/setupWizard';
import { SimulatorPreview } from './views/simulatorPreview';
import { readLocalMarker } from './workspace/localMarkers';
import { detectProject } from './workspace/projectDetection';

export function activate(
  context: Pick<vscode.ExtensionContext, 'subscriptions'> & {
    workspaceState?: HistoryStorage;
    storageUri?: vscode.Uri;
    globalState: {
      get(key: string): unknown;
      update(key: string, value: unknown): PromiseLike<void>;
    };
  },
): void {
  if (!vscode.workspace.isTrusted) return;
  const history = new FirmwareHistory(context.workspaceState);
  const archive = new FirmwareArchive(
    context.storageUri?.scheme === 'file'
      ? context.storageUri.fsPath
      : undefined,
  );
  const firmwareManager = new FirmwareManager(archive);
  const tree = new ProjectTree(
    () => vscode.workspace.workspaceFolders ?? [],
    (root) => detectProject((marker) => readLocalMarker(root, marker)),
    () => center.records(),
    () => serial.status,
    () =>
      (vscode.workspace.workspaceFolders ?? []).flatMap((folder) =>
        firmwareProfiles.map((profile) => ({
          name: folder.name,
          profile,
          entries: history.list(folder.uri.toString(), profile),
        })),
      ),
  );
  const preference = new AppearancePreference(
    () => context.globalState.get(appearanceStorageKey),
    (value) => context.globalState.update(appearanceStorageKey, value),
  );
  const preview = new SimulatorPreview(preference, context.workspaceState);
  const center = new BuildCenter(
    () => tree.refresh(),
    (folder) => preview.usesProject(folder),
    undefined,
    undefined,
    history,
    archive,
  );
  const serial = new SerialMonitor(() => tree.refresh());
  const flash = new FlashLab(
    archive,
    serial,
    context.storageUri?.scheme === 'file'
      ? context.storageUri.fsPath
      : undefined,
  );
  const setup = new SetupWizard(
    history,
    () => serial.status,
    undefined,
    undefined,
    archive,
  );
  const physical = new PhysicalLab(history, undefined, undefined, archive);
  const report = new DiagnosticReportPanel(
    archive,
    history,
    () => center.records(),
    (folder) => preview.reportEvidence(folder),
    (folder, profile) => physical.reportEvidence(folder, profile),
    undefined,
    (folder) =>
      context.storageUri?.scheme === 'file'
        ? new LocalFlashArchive(
            join(
              context.storageUri.fsPath,
              'flash-project-' + checkoutKey(folder.uri.toString()),
            ),
          ).latest()
        : Promise.resolve([]),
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
      setup.workspaceChanged();
      physical.workspaceChanged();
      report.workspaceChanged();
      serial.workspaceChanged();
    }),
    ...registerSimulatorCommands((folder) => preview.usesProject(folder)),
    center,
    ...center.commands(),
    vscode.commands.registerCommand(studioIds.advPinMap, openAdvPinMap),
    ...firmwareManager.commands(),
    vscode.commands.registerCommand(studioIds.recoveryPackage, () =>
      openRecovery(archive),
    ),
    vscode.commands.registerCommand(studioIds.exportRecoveryPackage, () =>
      openRecovery(archive, true),
    ),
    vscode.commands.registerCommand(studioIds.espIdfInspector, () =>
      openEspIdfInspector(history),
    ),
    vscode.commands.registerCommand(studioIds.memoryAnalyzer, () =>
      openMemoryAnalyzer(history, center.records()),
    ),
    flash,
    flash.command(),
    serial,
    ...serial.commands(),
    setup,
    setup.command(),
    physical,
    physical.command(),
    report,
    report.command(),
    preview,
    vscode.commands.registerCommand(studioIds.previewSimulator, () =>
      preview.open(),
    ),
  );
}
