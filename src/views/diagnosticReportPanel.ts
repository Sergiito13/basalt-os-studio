import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import type { FirmwareArchive, FirmwareEntry } from '../build/firmwareArchive';
import type { FirmwareHistory } from '../build/firmwareHistory';
import {
  type BuildRecord,
  type FirmwareProfile,
  firmwareProfiles,
  isFirmwareProfile,
} from '../core/buildTypes';
import {
  createDiagnosticReport,
  type Evidence,
  evidenceLabels,
  type FirmwareEvidence,
  type PhysicalEvidence,
  type ReportInput,
  reportText,
  type SimulatorEvidence,
} from '../core/diagnosticReport';
import { studioIds } from '../core/studioIds';
import { savePhysicalReport } from '../physical/exportReport';
import type { FlashEvent } from '../physical/flashWorkflow';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';
import { diagnosticReportHtml } from './diagnosticReportHtml';
import { bindPanelMessages } from './panelMessages';

type Choices = {
  profile: () => PromiseLike<string | undefined>;
  sections: () => PromiseLike<readonly Evidence[] | undefined>;
  firmware: (
    entries: readonly FirmwareEntry[],
  ) => PromiseLike<FirmwareEntry | undefined>;
};
const choices: Choices = {
  profile: () =>
    vscode.window.showQuickPick([...firmwareProfiles], {
      placeHolder: 'Choose report firmware profile',
    }),
  sections: async () => {
    const options = (Object.keys(evidenceLabels) as Evidence[]).map((id) => ({
      id,
      label: evidenceLabels[id],
      picked: id !== 'flash',
    }));
    return (
      await vscode.window.showQuickPick(options, {
        canPickMany: true,
        placeHolder: 'Select evidence sources to include',
      })
    )?.map((x) => x.id);
  },
  firmware: async (entries) =>
    (
      await vscode.window.showQuickPick(
        entries.map((entry) => ({
          entry,
          label: entry.version + ' | ' + new Date(entry.time).toISOString(),
          description: entry.profile + ' | ' + entry.bytes + ' B',
          detail: 'SHA-256 ' + entry.sha256,
        })),
        { placeHolder: 'Choose archived firmware for verification' },
      )
    )?.entry,
};
interface Session {
  folder: vscode.WorkspaceFolder;
  panel: vscode.WebviewPanel;
  text: string;
  busy: boolean;
}
function isExport(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    Object.hasOwn(value, 'type') &&
    Reflect.get(value, 'type') === 'export'
  );
}

/** Read-only snapshot. No automatic simulator, device, build or storage operations. */
export class DiagnosticReportPanel implements vscode.Disposable {
  private session: Session | undefined;
  private pending: Promise<void> | undefined;
  private disposed = false;
  constructor(
    private readonly archive: FirmwareArchive,
    private readonly history: FirmwareHistory,
    private readonly records: () => readonly BuildRecord[],
    private readonly simulation: (
      folder: vscode.WorkspaceFolder,
    ) => SimulatorEvidence | undefined,
    private readonly physical: (
      folder: vscode.WorkspaceFolder,
      profile: FirmwareProfile,
    ) => PhysicalEvidence | undefined,
    private readonly pick: Choices = choices,
    private readonly flashEvidence: (
      folder: vscode.WorkspaceFolder,
    ) => Promise<readonly FlashEvent[]> = () => Promise.resolve([]),
  ) {}
  command(): vscode.Disposable {
    return vscode.commands.registerCommand(studioIds.diagnosticReport, () =>
      this.open(),
    );
  }
  open(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.disposed) return Promise.resolve();
    const active = this.session;
    if (active && this.allowed(active)) {
      active.panel.reveal();
      return Promise.resolve();
    }
    if (!this.pending)
      this.pending = this.chooseReport()
        .catch(() => this.warn())
        .finally(() => {
          this.pending = undefined;
        });
    return this.pending;
  }
  private async chooseReport(): Promise<void> {
    const folder = await selectProject();
    if (!folder || !this.opened(folder)) return;
    const profile = await this.pick.profile();
    if (!isFirmwareProfile(profile) || !this.opened(folder)) return;
    const selected = await this.pick.sections();
    if (!selected?.length || !this.opened(folder)) return;
    await this.collect(folder, profile, selected);
  }
  private opened(folder: vscode.WorkspaceFolder): boolean {
    return !this.disposed && stillOpen(folder);
  }
  private allowed(session: Session): boolean {
    return this.session === session && this.opened(session.folder);
  }
  private warn(): void {
    void vscode.window.showWarningMessage(
      'Diagnostic report action unavailable. No device action was performed.',
    );
  }
  private async selectedFirmware(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
  ): Promise<FirmwareEvidence | undefined> {
    const project = folder.uri.toString();
    const list = await this.archive.list(project);
    if (!this.opened(folder)) return;
    const entries = list.entries.filter((entry) => entry.profile === profile);
    if (!entries.length) return;
    const entry = await this.pick.firmware(entries);
    if (!entry || !entries.includes(entry) || !this.opened(folder)) return;
    const result = await this.archive.verify(project, entry);
    if (!this.opened(folder)) return;
    return { entry, state: result.state, checkedAt: Date.now() };
  }
  private localEvidence(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
    selected: readonly Evidence[],
  ) {
    const simulation = selected.includes('simulation')
      ? this.simulation(folder)
      : undefined;
    const physical = selected.includes('physical')
      ? this.physical(folder, profile)
      : undefined;
    return {
      ...(simulation ? { simulation } : {}),
      ...(physical ? { physical } : {}),
    };
  }
  private async collect(
    folder: vscode.WorkspaceFolder,
    profile: FirmwareProfile,
    selected: readonly Evidence[],
  ): Promise<void> {
    const project = folder.uri.toString();
    const firmware = selected.includes('firmware')
      ? await this.selectedFirmware(folder, profile)
      : undefined;
    if (!this.opened(folder)) return;
    const flash = selected.includes('flash')
      ? await this.flashEvidence(folder)
      : undefined;
    if (!this.opened(folder)) return;
    const data: ReportInput = {
      project,
      profile,
      selected,
      generatedAt: Date.now(),
      ...(flash ? { flash } : {}),
      ...(firmware ? { firmware } : {}),
      ...this.localEvidence(folder, profile, selected),
      ...(selected.includes('build')
        ? {
            records: this.records(),
            history: this.history.list(project, profile),
          }
        : {}),
    };
    this.renderReport(folder, data);
  }
  private renderReport(
    folder: vscode.WorkspaceFolder,
    data: ReportInput,
  ): void {
    const report = createDiagnosticReport(data);
    this.session?.panel.dispose();
    const panel = vscode.window.createWebviewPanel(
      'basaltStudio.diagnosticReport',
      'BasaltOS diagnostic report',
      vscode.ViewColumn.One,
      { enableScripts: true, localResourceRoots: [] },
    );
    const session: Session = {
      folder,
      panel,
      text: reportText(report),
      busy: false,
    };
    this.session = session;
    panel.webview.html = diagnosticReportHtml(
      randomBytes(16).toString('hex'),
      report,
    );
    bindPanelMessages(
      panel,
      (value) => {
        if (isExport(value)) void this.export(session).catch(() => this.warn());
      },
      () => {
        if (this.session === session) this.session = undefined;
      },
    );
  }
  private async export(session: Session): Promise<void> {
    if (!this.allowed(session) || session.busy) return;
    session.busy = true;
    try {
      const target = await vscode.window.showSaveDialog({
        saveLabel: 'Export local diagnostic report',
        filters: { 'Text report': ['txt'] },
        title: 'Save a new text report (no overwrite)',
      });
      if (!target || !this.allowed(session)) return;
      if (
        target.scheme !== 'file' ||
        !(await savePhysicalReport(target.fsPath, session.text, () =>
          this.allowed(session),
        ))
      ) {
        this.warn();
        return;
      }
      if (this.allowed(session))
        void vscode.window.showInformationMessage(
          'Diagnostic report saved locally.',
        );
    } finally {
      session.busy = false;
    }
  }
  workspaceChanged(): void {
    this.session?.panel.dispose();
  }
  dispose(): void {
    this.disposed = true;
    this.workspaceChanged();
  }
}
