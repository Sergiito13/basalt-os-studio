import * as vscode from 'vscode';

import { studioIds } from '../core/studioIds';
import { saveLocalReport } from '../physical/exportReport';
import type { MetricsEvidence, MetricsSnapshot } from '../serial/metrics';
import { sha256 } from '../setup/artifact';
import { demoMetrics, metricsHtml, type MetricSource } from './metricsHtml';

export class MetricsPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private source: MetricSource = 'live';
  private timer?: ReturnType<typeof setInterval>;
  private disposed = false;
  private exporting = false;
  private saved: MetricsEvidence | undefined;
  private epoch = 0;
  constructor(
    private readonly live: () => MetricsSnapshot,
    private readonly save = saveLocalReport,
  ) {}
  private allowed() {
    return (
      !this.disposed && vscode.workspace.isTrusted && !vscode.env.remoteName
    );
  }
  reportEvidence(): MetricsEvidence | undefined {
    if (!this.allowed()) return;
    return this.saved ?? { snapshot: this.live(), capturedAt: Date.now() };
  }
  private snapshot() {
    return this.source === 'demo' ? demoMetrics() : this.live();
  }
  open(source: MetricSource) {
    if (!this.allowed()) return;
    this.source = source;
    if (!this.panel) {
      const panel = vscode.window.createWebviewPanel(
        'basaltStudio.metrics',
        'Cardputer ADV metrics',
        vscode.ViewColumn.One,
        { enableScripts: false, localResourceRoots: [] },
      );
      this.panel = panel;
      this.timer = setInterval(() => {
        if (this.panel?.visible) this.refresh();
      }, 2000);
      panel.onDidDispose(() => {
        if (this.panel === panel) {
          this.panel = undefined;
          clearInterval(this.timer);
        }
      });
    }
    this.refresh();
    this.panel.reveal();
  }
  private refresh() {
    if (this.panel && this.allowed())
      this.panel.webview.html = metricsHtml(this.snapshot(), this.source);
  }
  async export() {
    if (!this.allowed() || !this.panel || this.exporting) return;
    this.exporting = true;
    const panel = this.panel;
    const capturedAt = Date.now();
    const epoch = this.epoch;
    const source = this.source,
      snapshot = this.snapshot();
    try {
      const target = await vscode.window.showSaveDialog({
        saveLabel: 'Save structured metrics session (new JSON file)',
        filters: { 'Metrics JSON': ['json'] },
      });
      if (
        !target ||
        target.scheme !== 'file' ||
        !this.allowed() ||
        this.panel !== panel
      )
        return;
      const text =
        JSON.stringify(
          {
            schemaVersion: 1,
            source,
            capturedAt: new Date(capturedAt).toISOString(),
            ...snapshot,
          },
          null,
          2,
        ) + '\n';
      if (
        await this.save(
          target.fsPath,
          text,
          () => this.allowed() && this.panel === panel,
          '.json',
        )
      )
        this.savedResult(source, snapshot, capturedAt, text, epoch);
      else
        void vscode.window.showWarningMessage(
          'Metrics export unavailable. Choose a new local JSON file.',
        );
    } catch {
      void vscode.window.showWarningMessage(
        'Metrics export unavailable. No overwrite.',
      );
    } finally {
      this.exporting = false;
    }
  }
  private savedResult(
    source: MetricSource,
    snapshot: MetricsSnapshot,
    capturedAt: number,
    text: string,
    epoch: number,
  ) {
    if (source === 'live' && this.allowed() && this.epoch === epoch)
      this.saved = {
        snapshot,
        capturedAt,
        savedSha256: sha256(Buffer.from(text)),
      };
    void vscode.window.showInformationMessage(
      'Structured metrics saved locally.',
    );
  }
  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.liveMetrics, () =>
        this.open('live'),
      ),
      vscode.commands.registerCommand(studioIds.demoMetrics, () =>
        this.open('demo'),
      ),
      vscode.commands.registerCommand(studioIds.exportMetrics, () =>
        this.export(),
      ),
    ];
  }
  workspaceChanged() {
    this.epoch++;
    this.saved = undefined;
    this.panel?.dispose();
    clearInterval(this.timer);
  }
  dispose() {
    this.disposed = true;
    this.workspaceChanged();
  }
}
