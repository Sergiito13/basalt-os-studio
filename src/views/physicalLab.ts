import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import type { FirmwareArchive } from '../build/firmwareArchive';
import type { FirmwareHistory } from '../build/firmwareHistory';
import {
  type FirmwareProfile,
  firmwareProfiles,
  isFirmwareProfile,
} from '../core/buildTypes';
import type { PhysicalEvidence } from '../core/diagnosticReport';
import { studioIds } from '../core/studioIds';
import { exportText, labAction, PhysicalRun } from '../physical/checklist';
import { savePhysicalReport } from '../physical/exportReport';
import {
  recognized,
  selectProject,
  stillOpen,
} from '../simulator/simulatorCommands';
import { bindPanelMessages } from './panelMessages';
import { physicalLabHtml, stateMessage } from './physicalLabHtml';

interface Session {
  readonly folder: vscode.WorkspaceFolder;
  readonly run: PhysicalRun;
  readonly panel: vscode.WebviewPanel;
  busy: boolean;
  updatedAt: number;
}

/** One transient manual record; nothing is inferred from simulator or serial data. */
export class PhysicalLab implements vscode.Disposable {
  private session: Session | undefined;
  private selecting = false;
  private disposed = false;

  constructor(
    private readonly history: FirmwareHistory,
    private readonly pick: () => PromiseLike<string | undefined> = () =>
      vscode.window.showQuickPick([...firmwareProfiles], {
        placeHolder: 'Choose installed/intended firmware profile (manual)',
      }),
    private readonly save = savePhysicalReport,
    private readonly archive?: FirmwareArchive,
  ) {}

  command(): vscode.Disposable {
    return vscode.commands.registerCommand(studioIds.physicalLab, () =>
      this.open(),
    );
  }

  async open(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.selecting || this.disposed) return;
    if (this.session && this.allowed(this.session)) {
      this.session.panel.reveal();
      return;
    }
    this.selecting = true;
    try {
      const folder = await selectProject();
      if (!folder || !stillOpen(folder)) return;
      const profile = await this.pick();
      if (isFirmwareProfile(profile)) await this.create(folder, profile);
    } catch {
      this.warn();
    } finally {
      this.selecting = false;
    }
  }

  private async create(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
  ): Promise<void> {
    if (this.disposed || !stillOpen(folder) || !(await recognized(folder)))
      return;
    if (this.disposed || !stillOpen(folder)) return;
    this.session?.panel.dispose();
    const run = new PhysicalRun(
      profile,
      this.history.list(folder.uri.toString(), profile)[0],
    );
    const panel = vscode.window.createWebviewPanel(
      'basaltStudio.physicalLab',
      'Cardputer ADV physical validation',
      vscode.ViewColumn.One,
      { enableScripts: true, localResourceRoots: [] },
    );
    const session: Session = {
      folder,
      run,
      panel,
      busy: false,
      updatedAt: Date.now(),
    };
    this.session = session;
    panel.webview.html = physicalLabHtml(randomBytes(16).toString('hex'), run);
    bindPanelMessages(
      panel,
      (value) => {
        void this.handle(session, value).catch(() => this.warn());
      },
      () => {
        if (this.session === session) this.session = undefined;
      },
    );
  }
  private allowed(session: Session): boolean {
    return (
      !this.disposed && this.session === session && stillOpen(session.folder)
    );
  }

  private warn(): void {
    void vscode.window.showWarningMessage(
      'Physical checklist action unavailable. No device action was performed.',
    );
  }

  private async send(session: Session): Promise<void> {
    if (this.allowed(session))
      await session.panel.webview.postMessage(stateMessage(session.run));
  }

  private async handle(session: Session, value: unknown): Promise<void> {
    const action = labAction(value);
    if (!action || !this.allowed(session) || session.busy) return;
    if (action.type === 'record') {
      if (session.run.record(action.check, action.observation))
        session.updatedAt = Date.now();
      await this.send(session);
      return;
    }
    if (action.type === 'ready') {
      await this.send(session);
      return;
    }
    session.busy = true;
    try {
      if (action.type === 'linkCandidate') await this.linkCandidate(session);
      if (action.type === 'reset') await this.reset(session);
      if (action.type === 'export') await this.export(session);
    } finally {
      session.busy = false;
      await this.send(session);
    }
  }

  private async linkCandidate(session: Session) {
    if (!this.archive) return;
    const project = session.folder.uri.toString();
    const inventory = await this.archive.list(project);
    if (!this.allowed(session)) return;
    const entries = inventory.entries.filter(
      (entry) =>
        entry.profile === session.run.profile && entry.source === 'ci-declared',
    );
    const chosen = await vscode.window.showQuickPick(
      entries.map((entry) => ({
        label: String(entry.commit),
        detail: entry.sha256,
        entry,
      })),
      { placeHolder: 'Select CI-declared candidate to manually bind' },
    );
    if (!chosen) return;
    if (!this.allowed(session)) return;
    const pkg = await this.archive.recovery(project, chosen.entry);
    if (pkg.state !== 'verified' || !chosen.entry.commit || !chosen.entry.sdk) {
      this.warn();
      return;
    }
    const confirm = await vscode.window.showWarningMessage(
      'Manually bind candidate? This resets observations and does not prove installation.',
      { modal: true },
      { title: 'Bind candidate' },
    );
    if (!this.confirmed(session, confirm?.title)) return;
    session.run.bind({
      commit: chosen.entry.commit,
      sha256: chosen.entry.sha256,
      indexDigest: chosen.entry.sdk.indexDigest,
      source: 'ci-declared',
    });
    session.updatedAt = Date.now();
  }
  private confirmed(session: Session, title?: string) {
    return title === 'Bind candidate' && this.allowed(session);
  }
  private async reset(session: Session): Promise<void> {
    const chosen = await vscode.window.showWarningMessage(
      'Clear all manual observations in this checklist?',
      { modal: true },
      { title: 'Reset checklist' },
    );
    if (chosen?.title === 'Reset checklist' && this.allowed(session)) {
      session.run.reset();
      session.updatedAt = Date.now();
    }
  }

  private async export(session: Session): Promise<void> {
    const content = exportText(session.run);
    const target = await vscode.window.showSaveDialog({
      saveLabel: 'Export local physical validation report',
      filters: { 'Text report': ['txt'] },
      title: 'Save a new text report (no overwrite)',
    });
    if (!target || !this.allowed(session)) return;
    if (
      target.scheme !== 'file' ||
      !(await this.save(target.fsPath, content, () => this.allowed(session)))
    ) {
      this.warn();
      return;
    }
    if (this.allowed(session))
      void vscode.window.showInformationMessage(
        'Physical validation report saved locally.',
      );
  }

  reportEvidence(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
  ): PhysicalEvidence | undefined {
    const session = this.session;
    if (
      !session ||
      !this.allowed(session) ||
      session.folder.uri.toString() !== folder.uri.toString() ||
      session.run.profile !== profile
    )
      return;
    return { capturedAt: session.updatedAt, snapshot: session.run.snapshot() };
  }

  workspaceChanged(): void {
    this.session?.panel.dispose();
  }

  dispose(): void {
    this.disposed = true;
    this.workspaceChanged();
  }
}
