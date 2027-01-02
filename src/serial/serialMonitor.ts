import * as vscode from 'vscode';

import { studioIds } from '../core/studioIds';
import { SerialAnalyzerPanel } from '../views/serialAnalyzerPanel';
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
  private flashReserved = false;
  private generation = 0;
  private disposed = false;
  private source: SerialSource = 'none';
  private snapshot: SerialSnapshot = { text: '', truncated: false };
  private readonly session = new SerialSession(
    () => this.redraw(),
    (snapshot) => {
      if (this.source === 'live') this.snapshot = snapshot;
      if (!this.disposed) this.analyzer.refresh();
    },
  );
  private readonly analyzer = new SerialAnalyzerPanel({
    view: (query) => analyze(this.snapshot, this.source, this.status, query),
    busy: () => this.selecting || this.flashReserved || !this.session.available,
    demo: () => this.startDemo(),
    connect: () => this.connect(),
    disconnect: () => this.disconnect(),
    clear: () => this.clear(),
    close: () => this.close(),
  });
  constructor(private readonly changed: () => void) {}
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
      this.flashReserved ||
      this.selecting ||
      !this.session.available
    )
      return;
    this.session.clearCapture();
    this.source = 'demo';
    this.snapshot = demoSerial;
    this.openAnalyzer();
    this.redraw();
  }
  private canConnect(): boolean {
    return (
      !this.disposed &&
      vscode.workspace.isTrusted &&
      !this.flashReserved &&
      !this.selecting &&
      this.session.available
    );
  }
  async connect(): Promise<void> {
    if (!this.canConnect()) return;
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
    this.source = 'live';
    this.openAnalyzer();
    this.session.connect(selected);
  }
  reserveFlash(): (() => void) | undefined {
    if (
      this.disposed ||
      this.flashReserved ||
      this.selecting ||
      !this.session.available
    )
      return;
    this.flashReserved = true;
    return () => {
      this.flashReserved = false;
      this.redraw();
    };
  }
  async captureBoot(port: string): Promise<string | undefined> {
    if (
      !this.flashReserved ||
      this.disposed ||
      !this.session.available ||
      !vscode.workspace.isTrusted
    )
      return;
    this.source = 'live';
    this.openAnalyzer();
    this.session.connect(port);
    try {
      for (let i = 0; i < 50 && this.session.state === 'connecting'; i++)
        await new Promise((resolve) => setTimeout(resolve, 100));
      if (this.session.state !== 'connected') return;
      return await this.confirmBootCapture();
    } finally {
      this.disconnect();
    }
  }
  private async confirmBootCapture(): Promise<string | undefined> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const answer = await Promise.race([
        vscode.window.showInformationMessage(
          'Reception ready. Reset the SAME board manually now; observe startup; do not enter credentials. Capture is saved locally only.',
          { modal: true },
          'Save observed boot log',
        ),
        new Promise<undefined>((resolve) => {
          timer = setTimeout(() => resolve(undefined), 60000);
        }),
      ]);
      if (
        answer !== 'Save observed boot log' ||
        !vscode.workspace.isTrusted ||
        this.session.state !== 'connected'
      )
        return;
      return this.snapshot.text.slice(-65536) || undefined;
    } finally {
      clearTimeout(timer);
    }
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
