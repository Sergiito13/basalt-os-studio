import { expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { pinMapHtml } from '../src/views/advPinMapHtml';
import { openAdvPinMap } from '../src/views/advPinMapPanel';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

it('shows connector numbering, all 45 GPIO rows, source revision and conflict checker without hardware operations', () => {
  const html = pinMapHtml('test-nonce');
  expect(html).toContain('Cardputer ADV pin map');
  expect(html).toContain("script-src 'nonce-test-nonce'");
  expect(html).toContain('Connector view');
  expect(html).toContain('P3');
  expect(html).toContain('5VIN');
  expect(html).toContain('5VOUT');
  expect(html).toContain('GPIO38');
  expect(html.match(/data-row-gpio="/g) ?? []).toHaveLength(45);
  expect(html).toContain('cc6a3d3');
  expect(html).toContain('No device operation');
  expect(html).toContain('Conceptual assignment');
  expect(html).not.toContain('acquireVsCodeApi');
  expect(html).not.toContain('fetch(');
});
it('opens an interactive local webview from command without executing any task', () => {
  openAdvPinMap();
  expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
    'basaltStudio.advPinMap',
    'Cardputer ADV pin map',
    vscode.ViewColumn.One,
    { enableScripts: true, localResourceRoots: [] },
  );
  expect(createdPanels.at(-1)?.webview.html).toContain('Cardputer ADV pin map');
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
});
