import * as vscode from 'vscode';

import { studioIds } from '../core/studioIds';
import { SerialSession, type SerialState } from './serialSession';
import { baudRate, listSerialPorts } from './serialTransport';

const labels: Record<SerialState, string> = {
  disconnected: 'Disconnected',
  connecting: 'Connecting',
  connected: 'Connected (read-only)',
  disconnecting: 'Disconnecting',
  error: 'Port unavailable, disconnected or read error',
};

export class SerialMonitor implements vscode.Disposable {
  private channel: vscode.OutputChannel | undefined;
  private selecting = false;
  private generation = 0;
  private port = '';
  private text = '';
  private readonly session = new SerialSession(
    () => {
      this.redraw();
      this.changed();
    },
    (text) => {
      this.text = text;
      this.redraw();
    },
  );
  constructor(private readonly changed: () => void) {}
  get status(): string {
    return labels[this.session.state];
  }
  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.connectSerial, () =>
        this.connect(),
      ),
      vscode.commands.registerCommand(studioIds.disconnectSerial, () =>
        this.disconnect(),
      ),
    ];
  }
  private redraw(): void {
    this.channel?.replace(
      'Local USB serial | ' +
        this.status +
        ' | ' +
        this.port +
        ' | ' +
        baudRate +
        ' baud, 8N1\nReceive only. No commands or flashing.\n\n' +
        this.text,
    );
  }
  async connect(): Promise<void> {
    if (
      !vscode.workspace.isTrusted ||
      this.selecting ||
      !['disconnected', 'error'].includes(this.session.state)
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
    try {
      await this.selectPort(token);
    } catch {
      if (token === this.generation)
        void vscode.window.showWarningMessage(
          'Unable to list local serial ports.',
        );
    } finally {
      if (token === this.generation) this.selecting = false;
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
    if (!selected || !ports.includes(selected) || token !== this.generation)
      return;
    this.port = selected;
    this.channel ??= vscode.window.createOutputChannel(
      'BasaltOS Studio: USB serial',
    );
    this.channel.show(true);
    this.session.connect(selected);
  }
  disconnect(): void {
    this.generation++;
    this.selecting = false;
    this.session.disconnect();
  }
  dispose(): void {
    this.disconnect();
    this.channel?.dispose();
    this.channel = undefined;
  }
}
