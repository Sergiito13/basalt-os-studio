import { performance } from 'node:perf_hooks';

import * as vscode from 'vscode';

import { studioIds } from '../core/studioIds';
import { SerialAnalyzerPanel } from '../views/serialAnalyzerPanel';
import { MetricsHistory, MetricsStream } from './metrics';
import {
  analyze,
  demoSerial,
  type SerialSnapshot,
  type SerialSource,
} from './serialAnalyzer';
import { SerialSession, type SerialState } from './serialSession';
import { listSerialPorts } from './serialTransport';

const labels: Record<SerialState, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  connected: 'Connected (read-only)',
  disconnecting: 'Disconnecting',
  error: 'Port unavailable, disconnected or read error',
};

export class SerialMonitor implements vscode.Disposable {
  private selecting = false;
  private generation = 0;
  private disposed = false;
  private source: SerialSource = 'none';
  private snapshot: SerialSnapshot = { text: '', truncated: false };
  private readonly metrics = new MetricsHistory();
  private readonly stream = new MetricsStream(
    (value) => this.metrics.accept(value, performance.now()),
    (kind) => this.metrics.error(kind),
  );
  private readonly session = new SerialSession(
    () => this.redraw(),
    (snapshot) => {
      if (this.source === 'live') this.snapshot = snapshot;
      if (!this.disposed) this.analyzer.refresh();
    },
    undefined,
    (data) => {
      if (
        this.source === 'live' &&
        !this.disposed &&
        vscode.workspace.isTrusted
      )
        this.stream.push(data);
    },
  );
  private readonly analyzer = new SerialAnalyzerPanel({
    view: (query) => analyze(this.snapshot, this.source, this.status, query),
    busy: () => this.selecting || !this.session.available,
    demo: () => this.startDemo(),
    connect: () => this.connect(),
    disconnect: () => this.disconnect(),
    clear: () => this.clear(),
    close: () => this.close(),
  });
  constructor(private readonly changed: () => void) {}
  metricSnapshot() {
    return this.metrics.snapshot(
      performance.now(),
      this.source === 'live' && this.session.state === 'connected',
    );
  }
  private resetMetrics() {
    this.stream.reset();
    this.metrics.start();
  }
  get status(): string {
    if (this.source === 'demo') return 'Demo (synthetic, no port)';
    return labels[this.session.state];
  }
  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.openSerialAnalyzer, () =>
        this.openAnalyzer(),
      ),
      vscode.commands.registerCommand(studioIds.connectSerial, () =>
        this.connect(),
      ),
      vscode.commands.registerCommand(studioIds.disconnectSerial, () =>
        this.disconnect(),
      ),
    ];
  }
  openAnalyzer(): void {
    if (!this.disposed && vscode.workspace.isTrusted && !vscode.env.remoteName)
      this.analyzer.open();
  }
  private redraw(): void {
    if (this.disposed) return;
    this.analyzer.refresh();
    this.changed();
  }
  startDemo(): void {
    if (
      this.disposed ||
      !vscode.workspace.isTrusted ||
      vscode.env.remoteName ||
      this.selecting ||
      !this.session.available
    )
      return;
    this.session.clearCapture();
    this.resetMetrics();
    this.source = 'demo';
    this.snapshot = demoSerial;
    this.openAnalyzer();
    this.redraw();
  }
  async connect(): Promise<void> {
    if (
      this.disposed ||
      !vscode.workspace.isTrusted ||
      this.selecting ||
      !this.session.available
    )
      return;
    if (process.platform !== 'win32' || vscode.env.remoteName) {
      void vscode.window.showWarningMessage(
        'Serial monitor requires a local Windows VS Code session.',
      );
      return;
    }
    this.selecting = true;
    const token = ++this.generation;
    this.redraw();
    try {
      await this.selectPort(token);
    } catch {
      if (token === this.generation)
        void vscode.window.showWarningMessage(
          'Unable to list local serial ports.',
        );
    } finally {
      if (token === this.generation) {
        this.selecting = false;
        this.redraw();
      }
    }
  }
  private async selectPort(token: number): Promise<void> {
    const ports = await listSerialPorts();
    if (token !== this.generation) return;
    if (!ports.length) {
      void vscode.window.showWarningMessage(
        'No local COM ports found. Connect the Cardputer USB cable first.',
      );
      return;
    }
    const selected = await vscode.window.showQuickPick(ports, {
      placeHolder:
        'Select the Cardputer COM port to open (receive-only, 115200 baud)',
    });
    if (
      !selected ||
      !ports.includes(selected) ||
      token !== this.generation ||
      !vscode.workspace.isTrusted
    )
      return;
    this.resetMetrics();
    this.source = 'live';
    this.openAnalyzer();
    this.session.connect(selected);
  }
  disconnect(): void {
    this.generation++;
    this.selecting = false;
    if (this.source === 'demo') {
      this.source = 'none';
      this.snapshot = { text: '', truncated: false };
    } else this.session.disconnect();
    this.redraw();
  }
  clear(): void {
    this.snapshot = { text: '', truncated: false };
    this.session.clearCapture();
    this.redraw();
  }
  private close(): void {
    this.resetMetrics();
    // Drop private data and any pending selection before tearing down the transport.
    this.source = 'none';
    this.snapshot = { text: '', truncated: false };
    this.disconnect();
    this.session.clearCapture();
  }
  workspaceChanged(): void {
    this.analyzer.dispose();
    this.close();
  }
  dispose(): void {
    this.disposed = true;
    this.workspaceChanged();
  }
}
