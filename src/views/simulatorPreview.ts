import * as vscode from 'vscode';

import { previewHtml } from './previewHtml';

/** A single, script-free design preview. No simulator or device is started. */
export class SimulatorPreview implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;

  open(): void {
    if (!vscode.workspace.isTrusted) return;
    if (this.panel) {
      this.panel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'basaltStudio.simulatorPreview',
      'BasaltOS Simulator',
      vscode.ViewColumn.One,
      { enableScripts: false, localResourceRoots: [] },
    );
    this.panel = panel;
    panel.webview.html = previewHtml();
    panel.onDidDispose(() => {
      this.panel = undefined;
    });
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
