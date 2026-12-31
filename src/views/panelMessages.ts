import type * as vscode from 'vscode';

/** Each panel owns its webview listener until disposal. */
export function bindPanelMessages(
  panel: vscode.WebviewPanel,
  handler: (value: unknown) => void,
  onClose: () => void,
): void {
  const listener = panel.webview.onDidReceiveMessage(handler);
  panel.onDidDispose(() => {
    listener.dispose();
    onClose();
  });
}
