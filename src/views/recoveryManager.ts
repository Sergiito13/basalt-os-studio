import { join } from 'node:path';

import * as vscode from 'vscode';

import type { FirmwareArchive, FirmwareEntry } from '../build/firmwareArchive';
import { exportRecovery, type RecoveryPackage } from '../build/recoveryPackage';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';
import { recoveryHtml } from './recoveryPackageHtml';

type Option = vscode.QuickPickItem & { entry: FirmwareEntry };
type Picker = (
  options: Option[],
  exporting: boolean,
) => PromiseLike<Option | undefined>;
function active(folder: vscode.WorkspaceFolder): boolean {
  return stillOpen(folder) && vscode.workspace.isTrusted;
}
function defaultPicker(options: Option[], exporting: boolean) {
  return vscode.window.showQuickPick(options, {
    placeHolder: exporting
      ? 'Choose a saved build to verify and export'
      : 'Choose a saved build to inspect recovery package',
  });
}
function inspect(pkg: RecoveryPackage): void {
  const panel = vscode.window.createWebviewPanel(
    'basaltStudio.recoveryPackage',
    'Recovery packages',
    vscode.ViewColumn.One,
    { enableScripts: false, localResourceRoots: [] },
  );
  panel.webview.html = recoveryHtml(pkg);
}
async function exportSelected(
  archive: FirmwareArchive,
  folder: vscode.WorkspaceFolder,
  entry: FirmwareEntry,
  pkg: RecoveryPackage,
): Promise<void> {
  if (pkg.state !== 'verified') {
    void vscode.window.showErrorMessage(
      'Export blocked: recovery package missing or invalid. Application BIN alone is not a recovery package.',
    );
    return;
  }
  const destination = await vscode.window.showSaveDialog({
    title: 'Choose a NEW recovery package directory (no overwrite)',
    saveLabel: 'Create directory',
    defaultUri: vscode.Uri.file(
      join(
        folder.uri.fsPath,
        'ADV-' + entry.profile + '-' + entry.id + '.recovery',
      ),
    ),
  });
  if (!destination || destination.scheme !== 'file' || !active(folder)) return;
  const current = await archive.recovery(folder.uri.toString(), entry);
  if (!active(folder)) return;
  if (
    current.state === 'verified' &&
    (await exportRecovery(destination.fsPath, current))
  )
    void vscode.window.showInformationMessage(
      'Recovery package exported and verified. No device operation performed.',
    );
  else
    void vscode.window.showErrorMessage(
      'Export failed: existing destination, changed archive or unavailable files. Nothing was overwritten; incomplete exports have no manifest.',
    );
}
async function chooseBuild(
  archive: FirmwareArchive,
  folder: vscode.WorkspaceFolder,
  exporting: boolean,
  pick: Picker,
): Promise<Option | undefined> {
  const project = folder.uri.toString();
  const inventory = await archive.list(project);
  if (!active(folder)) return;
  const options = inventory.entries.map((entry) => ({
    entry,
    label: 'ADV ' + entry.profile + ' · ' + entry.version,
    description: new Date(entry.time).toISOString(),
  }));
  if (!options.length) {
    void vscode.window.showInformationMessage(
      'No saved application builds. Run an explicit ADV firmware build first.',
    );
    return;
  }
  const picked = await pick(options, exporting);
  return picked;
}
export async function openRecovery(
  archive: FirmwareArchive,
  exporting = false,
  pick: Picker = defaultPicker,
): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = await selectProject();
  if (!folder || !active(folder)) return;
  const project = folder.uri.toString();
  const picked = await chooseBuild(archive, folder, exporting, pick);
  if (!picked || !active(folder)) return;
  const pkg = await archive.recovery(project, picked.entry);
  if (!active(folder)) return;
  if (exporting) await exportSelected(archive, folder, picked.entry, pkg);
  else inspect(pkg);
}
