import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { MetricsHistory } from '../src/serial/metrics';
import { demoMetrics, metricsHtml } from '../src/views/metricsHtml';
import { MetricsPanel } from '../src/views/metricsPanel';
import { createdPanels } from './support/api';
vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});
it('shows live N/D without opening serial, and synthetic demo with charts', () => {
  const live = vi.fn(() => new MetricsHistory().snapshot(0, false));
  const panel = new MetricsPanel(live);
  try {
    panel.open('live');
    expect(createdPanels[0]?.webview.html).toContain('N/D');
    expect(createdPanels[0]?.webview.html).toContain('RECEIVE-ONLY');
    expect(createdPanels[0]?.webview.html).not.toContain('DEMO · synthetic');
    panel.open('demo');
    expect(createdPanels[0]?.webview.html).toContain('DEMO · synthetic');
    expect(createdPanels[0]?.webview.html).toContain('<polyline');
    expect(createdPanels[0]?.webview.html).toContain('app_main');
    expect(createdPanels[0]?.webview.html).not.toContain('<script');
    expect(live).toHaveBeenCalledOnce();
  } finally {
    panel.dispose();
  }
});
it('saves explicit structured JSON only; does not overwrite; blocks untrusted access', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-metrics-'));
  const panel = new MetricsPanel(() => new MetricsHistory().snapshot(0, false));
  try {
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
    panel.open('demo');
    expect(createdPanels).toHaveLength(0);
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
    panel.open('demo');
    const file = join(root, 'session.json');
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(file),
    );
    await panel.export();
    const text = await readFile(file, 'utf8');
    expect(JSON.parse(text) as unknown).toMatchObject({
      schemaVersion: 1,
      source: 'demo',
      samples: expect.any(Array) as unknown,
    });
    expect(text).not.toContain('rawSerial');
    await panel.export();
    expect(await readFile(file, 'utf8')).toBe(text);
    expect(vscode.window.showWarningMessage).toHaveBeenCalled();
  } finally {
    panel.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
it('marks unavailable current values and retains history without calling them live', () => {
  const demo = demoMetrics();
  const html = metricsHtml({ ...demo, state: 'stale' }, 'live');
  expect(html).toContain('State: stale');
  expect(html).toContain('<strong>N/D</strong>');
  expect(html).toContain('<polyline');
});

it('links the last successfully saved LIVE session digest to report even after panel close, never demo', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-metrics-evidence-'));
  const live = demoMetrics(); // synthetic transport fixture used only as mocked live input
  const panel = new MetricsPanel(() => live);
  try {
    panel.open('demo');
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(join(root, 'demo.json')),
    );
    await panel.export();
    expect(panel.reportEvidence()?.savedSha256).toBeUndefined();
    panel.open('live');
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(join(root, 'live.json')),
    );
    await panel.export();
    const evidence = panel.reportEvidence();
    expect(evidence?.savedSha256).toMatch(/^[a-f0-9]{64}$/);
    createdPanels[0]?.dispose();
    expect(panel.reportEvidence()).toEqual(evidence);
    panel.workspaceChanged();
    expect(panel.reportEvidence()?.savedSha256).toBeUndefined();
  } finally {
    panel.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('graphs task identity by boot epoch and id, never merges identical task labels with different ids', () => {
  const snapshot = demoMetrics();
  const [first, second, third] = snapshot.samples;
  if (!first || !second || !third) throw Error('Missing fixture');
  const html = metricsHtml(
    {
      ...snapshot,
      samples: [
        { ...first, epoch: 0, tasks: [[1, 'app_main', 100]] },
        { ...second, epoch: 0, tasks: [[2, 'app_main', 200]] },
        { ...third, epoch: 1, tasks: [[2, 'app_main', 300]] },
      ],
    },
    'live',
  );
  expect(html).toContain('app_main (epoch 0, task ID 1): N/D');
  expect(html).toContain('app_main (epoch 0, task ID 2): N/D');
  expect(html).toContain('app_main (epoch 1, task ID 2): 300 B');
});
