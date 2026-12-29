import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import {
  analyze,
  demoSerial,
  type SerialQuery,
} from '../src/serial/serialAnalyzer';
import { serialAnalyzerHtml } from '../src/views/serialAnalyzerHtml';
import { SerialAnalyzerPanel } from '../src/views/serialAnalyzerPanel';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});
function fixture() {
  const controls = {
    view: vi.fn((query: SerialQuery) =>
      analyze(demoSerial, 'demo', 'Synthetic', query),
    ),
    busy: vi.fn(() => false),
    demo: vi.fn(),
    connect: vi.fn(() => Promise.resolve()),
    disconnect: vi.fn(),
    clear: vi.fn(),
    close: vi.fn(),
  };
  const analyzer = new SerialAnalyzerPanel(controls);
  analyzer.open();
  const panel = createdPanels[0];
  if (!panel) throw Error('Expected panel');
  return { controls, analyzer, panel };
}

it('opens one script-restricted RAM-only panel; validates messages, filters, and clears on close', async () => {
  const { controls, analyzer, panel } = fixture();
  expect(panel.webview.html).toContain("default-src 'none'");
  expect(panel.webview.html).toContain('textContent=row.text');
  expect(serialAnalyzerHtml('fixture-nonce')).not.toContain('innerHTML');
  analyzer.open();
  expect(createdPanels).toHaveLength(1);
  expect(panel.webview.postMessage).not.toHaveBeenCalled();
  panel.message({ type: 'ready' });
  await vi.waitFor(() =>
    expect(panel.webview.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({ source: 'demo' }),
    ),
  );
  panel.message({ type: 'query', filter: 'error', search: 'keyboard' });
  await vi.waitFor(() =>
    expect(panel.webview.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        rows: [
          expect.objectContaining({
            text: 'E (51) keyboard: synthetic read failure',
          }),
        ],
      }),
    ),
  );
  const count = panel.webview.postMessage.mock.calls.length;
  panel.message({ type: 'query', filter: 'bad', search: 'ignored' });
  panel.message({ type: 'run', command: 'do not execute' });
  panel.message(null);
  expect(panel.webview.postMessage.mock.calls.length).toBe(count);
  panel.message({ type: 'demo' });
  panel.message({ type: 'connect' });
  panel.message({ type: 'disconnect' });
  panel.message({ type: 'clear' });
  expect(controls.demo).toHaveBeenCalledTimes(1);
  expect(controls.connect).toHaveBeenCalledTimes(1);
  expect(controls.disconnect).toHaveBeenCalledTimes(1);
  expect(controls.clear).toHaveBeenCalledTimes(1);
  panel.dispose();
  expect(controls.close).toHaveBeenCalledTimes(1);
  panel.message({ type: 'demo' });
  expect(controls.demo).toHaveBeenCalledTimes(1);
});

it('coalesces slow outbound delivery and refuses background rendering', async () => {
  const { analyzer, panel } = fixture();
  let deliver: (value: boolean) => void = () => undefined;
  panel.webview.postMessage.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        deliver = resolve;
      }),
  );
  panel.message({ type: 'ready' });
  for (let i = 0; i < 100; i++) analyzer.refresh();
  expect(panel.webview.postMessage).toHaveBeenCalledTimes(1);
  deliver(true);
  await vi.waitFor(() =>
    expect(panel.webview.postMessage).toHaveBeenCalledTimes(2),
  );
  panel.visible = false;
  analyzer.refresh();
  analyzer.refresh();
  expect(panel.webview.postMessage).toHaveBeenCalledTimes(2);
  analyzer.dispose();
});

it('exports only the delivered filtered snapshot after consent, never overwriting a file', async () => {
  const { analyzer, panel } = fixture();
  const root = await mkdtemp(join(tmpdir(), 'studio-serial-export-'));
  const target = join(root, 'fixture.txt');
  try {
    panel.message({ type: 'ready' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledTimes(1),
    );
    panel.message({ type: 'query', filter: 'error', search: 'keyboard' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledTimes(2),
    );
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
    );
    expect(vscode.window.showSaveDialog).not.toHaveBeenCalled();
    await new Promise<void>((resolve) => setImmediate(resolve));
    vi.mocked(vscode.window.showWarningMessage).mockResolvedValue({
      title: 'Export shown lines',
    });
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(target),
    );
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showInformationMessage).toHaveBeenCalled(),
    );
    const report = await readFile(target, 'utf8');
    expect(report).toContain('SYNTHETIC DEMO');
    expect(report).toContain('E (51) keyboard: synthetic read failure');
    expect(report).not.toContain('[ERROR] demonstration error');
    expect(report).not.toContain('No error detected');
    await writeFile(target, 'original fixture');
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalledWith(
        expect.stringContaining('action unavailable'),
      ),
    );
    expect(await readFile(target, 'utf8')).toBe('original fixture');
  } finally {
    analyzer.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('does not export stale data after clear while confirmation is pending', async () => {
  const { analyzer, panel } = fixture();
  panel.message({ type: 'ready' });
  await vi.waitFor(() => expect(panel.webview.postMessage).toHaveBeenCalled());
  let confirm: (value: { title: string }) => void = () => undefined;
  vi.mocked(vscode.window.showWarningMessage).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        confirm = resolve;
      }),
  );
  panel.message({ type: 'export' });
  await vi.waitFor(() =>
    expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
  );
  panel.message({ type: 'clear' });
  confirm({ title: 'Export shown lines' });
  await new Promise<void>((resolve) => setImmediate(resolve));
  expect(vscode.window.showSaveDialog).not.toHaveBeenCalled();
  analyzer.dispose();
});
