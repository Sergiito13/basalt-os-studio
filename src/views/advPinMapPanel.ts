import { randomBytes } from 'node:crypto';

import * as vscode from 'vscode';

import { pinMapHtml } from './advPinMapHtml';

/** Static reference viewer. No workspace reads, build tasks, commands or hardware access. */
export function openAdvPinMap(): void {
  if (!vscode.workspace.isTrusted) return;
  const panel = vscode.window.createWebviewPanel(
    'basaltStudio.advPinMap',
    'Cardputer ADV pin map',
    vscode.ViewColumn.One,
    { enableScripts: true, localResourceRoots: [] },
  );
  panel.webview.html = pinMapHtml(randomBytes(18).toString('base64url'));
}
