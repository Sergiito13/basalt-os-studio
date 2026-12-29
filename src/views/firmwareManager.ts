import * as vscode from 'vscode';

import type { FirmwareArchive, FirmwareEntry } from '../build/firmwareArchive';
import { studioIds } from '../core/studioIds';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';

type Option = vscode.QuickPickItem & { entry: FirmwareEntry };

function option(entry: FirmwareEntry): Option {
  const source = entry.commit
    ? entry.commit +
      (entry.source === 'dirty-or-changed'
        ? ' (dirty/changed; not exact build provenance)'
        : ' (clean at build boundaries)')
    : 'commit unavailable';
  return {
    entry,
    label: 'ADV ' + entry.profile + ' · ' + entry.version,
    description:
      'Passed · ' + entry.bytes + ' B · ' + new Date(entry.time).toISOString(),
    detail: source + ' · SHA-256 ' + entry.sha256,
  };
}

export class FirmwareManager {
  constructor(private readonly archive: FirmwareArchive) {}

  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.selectFirmware, () =>
        this.open(false),
      ),
      vscode.commands.registerCommand(studioIds.deleteFirmware, () =>
        this.open(true),
      ),
    ];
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
      'Delete only this saved BIN and its metadata? ' + selected.label,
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
