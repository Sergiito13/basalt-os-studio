import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { previewHtml } from '../src/views/previewHtml';
import { SimulatorPreview } from '../src/views/simulatorPreview';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('renders a static ADV with bounded keyboard, clear phase status and no scripts or resources', () => {
  const html = previewHtml();
  expect(html).toContain('Cardputer ADV');
  expect(html).toContain('240 &times; 135 px');
  expect(html).toContain("default-src 'none'");
  expect(html).not.toMatch(/<script|https?:|<iframe|on(?:click|load)=/i);
  expect(html.match(/class="key-row"/g)).toHaveLength(4);
  expect(html.match(/class="key /g)).toHaveLength(56);
  expect(html.match(/<button disabled>/g)).toHaveLength(4);
  expect(html).toContain('not connected yet');
});

it('opens one script-free panel, reveals it, and can reopen after disposal', () => {
  const preview = new SimulatorPreview();
  preview.open();
  const create = vi.mocked(vscode.window.createWebviewPanel);
  expect(create).toHaveBeenCalledWith(
    'basaltStudio.simulatorPreview',
    'BasaltOS Simulator',
    vscode.ViewColumn.One,
    { enableScripts: false, localResourceRoots: [] },
  );
  const first = createdPanels[0];
  expect(first?.webview.html).toBe(previewHtml());
  preview.open();
  expect(create).toHaveBeenCalledTimes(1);
  expect(first?.reveal).toHaveBeenCalledTimes(1);
  first?.dispose();
  preview.open();
  expect(create).toHaveBeenCalledTimes(2);
  preview.dispose();
  const second = createdPanels[1];
  expect(second?.dispose).toHaveBeenCalledTimes(1);
  preview.dispose();
});

it('does not open when the workspace is untrusted', () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  new SimulatorPreview().open();
  expect(vscode.window.createWebviewPanel).not.toHaveBeenCalled();
});
