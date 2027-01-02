import * as vscode from 'vscode';

import type { FirmwareArchive, FirmwareEntry } from '../build/firmwareArchive';
import { compareFirmware } from '../build/firmwareComparison';
import { studioIds } from '../core/studioIds';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';
import { comparisonHtml } from './firmwareComparisonHtml';

type Option = vscode.QuickPickItem & { entry: FirmwareEntry };

function option(entry: FirmwareEntry): Option {
  const source = entry.commit
    ? entry.commit +
      (entry.source === 'ci-declared'
        ? ' (CI-declared; not proof of installed image)'
        : entry.source === 'dirty-or-changed'
          ? ' (dirty/changed; not exact build provenance)'
          : ' (clean at build boundaries)')
    : 'commit unavailable';
  return {
    entry,
    label: 'ADV ' + entry.profile + ' · ' + entry.version,
    description:
      (entry.status === 'candidate' ? 'CI candidate' : 'Passed') +
      ' · ' +
      entry.bytes +
      ' B · ' +
      new Date(entry.time).toISOString(),
    detail: source + ' · SHA-256 ' + entry.sha256,
  };
}

export class FirmwareManager {
  constructor(private readonly archive: FirmwareArchive) {}

  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.importCandidate, () =>
        this.importCandidate(),
      ),
      vscode.commands.registerCommand(studioIds.selectFirmware, () =>
        this.open(false),
      ),
      vscode.commands.registerCommand(studioIds.compareFirmware, () =>
        this.compare(),
      ),
      vscode.commands.registerCommand(studioIds.deleteFirmware, () =>
        this.open(true),
      ),
    ];
  }

  async importCandidate(): Promise<void> {
    if (!vscode.workspace.isTrusted) return;
    const folder = await selectProject();
    if (!folder || !stillOpen(folder)) return;
    const selected = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: 'Import CI candidate folder',
    });
    const uri = selected?.[0];
    if (
      !uri ||
      uri.scheme !== 'file' ||
      !stillOpen(folder) ||
      !vscode.workspace.isTrusted
    )
      return;
    const result = await this.archive.importCandidate(
      folder.uri.toString(),
      uri.fsPath,
    );
    if (result === 'saved')
      void vscode.window.showInformationMessage(
        'CI-declared candidate verified and archived. No CI attestation, installation or flash action established.',
      );
    else
      void vscode.window.showWarningMessage(
        'Candidate was not imported: ' + result,
      );
  }
  async open(remove: boolean): Promise<void> {
    if (!vscode.workspace.isTrusted) return;
    const folder = await selectProject();
    if (!folder || !stillOpen(folder)) return;
    const selected = await this.pick(folder, remove);
    if (!selected || !stillOpen(folder)) return;
    if (remove) await this.remove(folder, selected);
    else await this.verify(folder, selected);
  }

  async compare(): Promise<void> {
    if (!vscode.workspace.isTrusted) return;
    const folder = await selectProject();
    if (!folder || !stillOpen(folder)) return;
    const selected = await this.pickComparison(folder);
    if (!selected || !stillOpen(folder)) return;
    await this.showComparison(folder, selected.a, selected.b);
  }

  private async pickComparison(
    folder: vscode.WorkspaceFolder,
  ): Promise<{ a: Option; b: Option } | undefined> {
    const project = folder.uri.toString();
    const inventory = await this.archive.list(project);
    if (!stillOpen(folder)) return;
    const eligible = inventory.entries.filter((a) =>
      inventory.entries.some((b) => compareFirmware(a, b) !== undefined),
    );
    if (!eligible.length) {
      void vscode.window.showInformationMessage(
        'At least two archived successful builds of the same profile are required.',
      );
      return;
    }
    const a = await vscode.window.showQuickPick(eligible.map(option), {
      placeHolder: 'Select baseline firmware (A)',
      matchOnDescription: true,
      matchOnDetail: true,
    });
    if (!a || !stillOpen(folder)) return;
    const b = await vscode.window.showQuickPick(
      eligible.filter((entry) => compareFirmware(a.entry, entry)).map(option),
      {
        placeHolder: 'Select comparison firmware (B), same profile',
        matchOnDescription: true,
        matchOnDetail: true,
      },
    );
    if (!b || !stillOpen(folder)) return;
    return { a, b };
  }

  private async showComparison(
    folder: vscode.WorkspaceFolder,
    a: Option,
    b: Option,
  ): Promise<void> {
    const project = folder.uri.toString();
    const result = compareFirmware(a.entry, b.entry);
    if (!result) return;
    const first = await this.archive.verify(project, a.entry);
    const second = await this.archive.verify(project, b.entry);
    if (!stillOpen(folder) || !vscode.workspace.isTrusted) return;
    if (first.state !== 'verified' || second.state !== 'verified') {
      void vscode.window.showErrorMessage(
        'Comparison cancelled: one or both archived BIN files are missing, changed or invalid.',
      );
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'basaltStudio.firmwareComparison',
      'Firmware comparison',
      vscode.ViewColumn.One,
      { enableScripts: false, localResourceRoots: [] },
    );
    panel.webview.html = comparisonHtml(a.entry, b.entry, result);
  }

  private async pick(
    folder: vscode.WorkspaceFolder,
    remove: boolean,
  ): Promise<Option | undefined> {
    const inventory = await this.archive.list(folder.uri.toString());
    if (!stillOpen(folder)) return;
    if (inventory.unavailable || inventory.full)
      void vscode.window.showWarningMessage(
        'Firmware archive: ' +
          inventory.unavailable +
          ' unreadable record(s); ' +
          (inventory.full ? 'storage full.' : 'no automatic deletion.'),
      );
    if (!inventory.entries.length) {
      void vscode.window.showInformationMessage(
        'No verified build archive for this checkout yet. Run an explicit ADV firmware build.',
      );
      return;
    }
    return vscode.window.showQuickPick(inventory.entries.map(option), {
      placeHolder: remove
        ? 'Delete an archived application BIN'
        : 'Select and verify an archived Cardputer ADV application BIN',
      matchOnDescription: true,
      matchOnDetail: true,
    });
  }

  private async verify(
    folder: vscode.WorkspaceFolder,
    selected: Option,
  ): Promise<void> {
    const result = await this.archive.verify(
      folder.uri.toString(),
      selected.entry,
    );
    if (!stillOpen(folder)) return;
    if (result.state !== 'verified') {
      void vscode.window.showErrorMessage(
        'Archived BIN is missing, changed or invalid. Do not use it.',
      );
      return;
    }
    void vscode.window.showInformationMessage(
      'Verified local ADV application BIN: ' +
        selected.label +
        ' | ' +
        selected.entry.bytes +
        ' B | SHA-256 ' +
        selected.entry.sha256 +
        '. Not a complete flash package; no device operation performed. File: ' +
        result.path,
      { modal: true },
    );
  }

  private async remove(
    folder: vscode.WorkspaceFolder,
    selected: Option,
  ): Promise<void> {
    const choice = await vscode.window.showWarningMessage(
      'Delete this saved BIN, associated recovery files and metadata? ' +
        selected.label,
      { modal: true },
      { title: 'Delete archived BIN' },
    );
    if (choice?.title !== 'Delete archived BIN' || !stillOpen(folder)) return;
    const deleted = await this.archive.remove(
      folder.uri.toString(),
      selected.entry.id,
    );
    if (deleted)
      void vscode.window.showInformationMessage(
        'Archived BIN deleted. Build history and original checkout unchanged.',
      );
    else
      void vscode.window.showErrorMessage(
        'Could not delete the archived BIN safely.',
      );
  }
}
