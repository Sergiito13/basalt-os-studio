import * as vscode from 'vscode';

import type { FirmwareArchive } from '../build/firmwareArchive';
import type { FirmwareHistory } from '../build/firmwareHistory';
import {
  type FirmwareProfile,
  firmwareProfiles,
  isFirmwareProfile,
} from '../core/buildTypes';
import { studioIds } from '../core/studioIds';
import { type Preflight, preflight } from '../setup/preflight';
import {
  recognized,
  selectProject,
  stillOpen,
} from '../simulator/simulatorCommands';
import { setupHtml } from './setupHtml';

export class SetupWizard implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private running = false;
  private disposed = false;

  constructor(
    private readonly history: FirmwareHistory,
    private readonly serial: () => string,
    private readonly collect = preflight,
    private readonly pick: () => PromiseLike<string | undefined> = () =>
      vscode.window.showQuickPick([...firmwareProfiles], {
        placeHolder: 'Choose first-connection firmware profile',
      }),
    private readonly archive?: FirmwareArchive,
  ) {}

  command(): vscode.Disposable {
    return vscode.commands.registerCommand(studioIds.setupWizard, () =>
      this.open(),
    );
  }

  async open(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.running || this.disposed) return;
    this.running = true;
    try {
      const folder = await selectProject();
      if (!folder || !stillOpen(folder)) return;
      const profile = await this.pick();
      if (!isFirmwareProfile(profile)) return;
      await this.collectFor(folder, profile);
    } catch {
      void vscode.window.showWarningMessage(
        'Local preflight unavailable. Review the project and local tools; no firmware command was run.',
      );
    } finally {
      this.running = false;
    }
  }
  private async collectFor(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
  ): Promise<void> {
    if (!stillOpen(folder) || !(await recognized(folder))) return;
    const data = await this.collect(
      folder.uri.fsPath,
      folder.name,
      profile,
      process.platform,
      process.env.PATH ?? '',
      this.history.list(folder.uri.toString(), profile)[0],
      this.serial(),
    );
    if (!data || this.disposed || !stillOpen(folder)) return;
    await this.addArchive(data, folder, profile);
    if (!this.disposed && stillOpen(folder)) this.show(data);
  }

  private async addArchive(
    data: Preflight,
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
  ) {
    const project = folder.uri.toString();
    const entry = (await this.archive?.list(project))?.entries.find(
      (row) => row.profile === profile,
    );
    if (
      entry &&
      this.archive &&
      (await this.archive.verify(project, entry)).state === 'verified'
    ) {
      data.savedFirmware = {
        entry,
        complete:
          (await this.archive.recovery(project, entry)).state === 'verified',
      };
    }
  }
  private show(data: Preflight): void {
    if (!this.panel) {
      const panel = vscode.window.createWebviewPanel(
        'basaltStudio.setup',
        'Cardputer ADV setup',
        vscode.ViewColumn.One,
        { enableScripts: false, localResourceRoots: [] },
      );
      this.panel = panel;
      panel.onDidDispose(() => {
        if (this.panel === panel) this.panel = undefined;
      });
    }
    this.panel.webview.html = setupHtml(data);
    this.panel.reveal();
  }

  workspaceChanged(): void {
    this.panel?.dispose();
  }

  dispose(): void {
    this.disposed = true;
    this.workspaceChanged();
  }
}
