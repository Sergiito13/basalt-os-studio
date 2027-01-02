import { chmod, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import {
  type Appearance,
  AppearancePreference,
  appearances,
} from '../src/core/appearance';
import { BridgeSession } from '../src/simulator/bridgeSession';
import * as performance from '../src/simulator/performance';
import { perform } from '../src/simulator/simulatorCommands';
import { previewHtml } from '../src/views/previewHtml';
import { SimulatorPreview } from '../src/views/simulatorPreview';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

function makePreference() {
  return new AppearancePreference(
    () => undefined,
    () => Promise.resolve(),
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('renders an ADV canvas, nonce-bound script and controls without outside resources', () => {
  const html = previewHtml('fixture');
  expect(html).toContain('Cardputer ADV');
  expect(html).toContain('240 &times; 135 px');
  expect(html).toContain("default-src 'none'");
  expect(html).toContain("script-src 'nonce-fixture'");
  expect(html).toContain('<script nonce="fixture">');
  expect(html).toContain('canvas id="lcd" width="240" height="135"');
  expect(html).not.toMatch(/https?:|<iframe|on(?:click|load)=/i);
  expect(html.match(/class="key-row"/g)).toHaveLength(4);
  expect(html.match(/class="key /g)).toHaveLength(56);
  expect(html).toContain('RAM-only demo');
  expect(html).toContain('Regression suite');
  expect(html).toContain('id="suite-run"');
  expect(html).toContain('Energy laboratory (SIM)');
  expect(html).toContain('Standby power bank (SIM)');
  expect(html).toContain('data-action="startStandby"');
  expect(html).toContain('data-action="cancelStandby"');
  expect(html).toContain('Performance laboratory (BSST-018)');
  expect(html).toContain('data-action="startPerformance"');
  expect(html).toContain('data-action="startEnergy"');
  expect(html).toContain('data-action="startStorage"');
  expect(html).toContain('microSD laboratory (SIM)');
  expect(html).toContain('data-action="startStorageFile"');
  expect(html).toContain('data-action="cancelStorageFile"');
  expect(html).toContain('storage-file-timeline');
  expect(html).toMatch(/temperature: N\/D/);
});

it('uses the same device and magnified canvas with one mapped keyboard across all skins', () => {
  for (const id of ['adv', 'classic', 'zero', 'screen'] as const) {
    const html = previewHtml('fixture', id);
    expect(html).toContain('data-appearance="' + id + '"');
    expect(html).toContain('value="' + id + '" selected');
    expect(html).toContain(appearances[id]);
    expect(html.match(/<canvas /g)).toHaveLength(5);
    expect(html).toContain('canvas id="lcd" width="240" height="135"');
    expect(html).toContain('canvas id="zoom-lcd" width="240" height="135"');
    expect(html).toContain('id="zoom-panel" data-zoom="1"');
    expect(html).toContain('value="4">4×');
    expect(html.match(/class="key /g)).toHaveLength(56);
    expect(html).toContain('same ADV emulation and live session');
    expect(html).toContain('data-action="restart"');
  }
  const screen = previewHtml('fixture', 'screen');
  expect(screen).toContain('[data-appearance="screen"] .keyboard');
  expect(screen).toContain('display:none');
  expect(screen).toContain('tabindex="0"');
});

it('switches while running without start, stop, restart or rebuilding the webview', async () => {
  let saved: unknown;
  const write = vi.fn((value: Appearance) => {
    saved = value;
    return Promise.resolve();
  });
  const preference = new AppearancePreference(() => saved, write);
  const preview = new SimulatorPreview(preference);
  const start = vi.spyOn(BridgeSession.prototype, 'start');
  const stop = vi.spyOn(BridgeSession.prototype, 'stop');
  vi.spyOn(BridgeSession.prototype, 'state', 'get').mockReturnValue('running');
  preview.open();
  const panel = createdPanels[0];
  const initial = panel?.webview.html;
  for (const appearance of ['classic', 'zero', 'screen'] as const)
    panel?.message({ type: 'appearance', appearance });
  await vi.waitFor(() => expect(write).toHaveBeenCalledTimes(3));
  expect(preference.value).toBe('screen');
  expect(panel?.webview.html).toBe(initial);
  expect(start).not.toHaveBeenCalled();
  expect(stop).not.toHaveBeenCalled();
  panel?.message({ type: 'appearance', appearance: 'unknown' });
  panel?.message({ type: 'ready' });
  expect(panel?.webview.postMessage).toHaveBeenCalledWith({
    type: 'appearance',
    appearance: 'screen',
  });
  expect(write).toHaveBeenCalledTimes(3);
  panel?.dispose();
  const reopened = new SimulatorPreview(
    new AppearancePreference(() => saved, write),
  );
  reopened.open();
  expect(createdPanels[1]?.webview.html).toContain('data-appearance="screen"');
  reopened.dispose();
});

function assertResourceScope(
  call: Parameters<typeof vscode.window.createWebviewPanel> | undefined,
) {
  expect(call?.slice(0, 3)).toEqual([
    'basaltStudio.simulatorPreview',
    'BasaltOS Simulator',
    vscode.ViewColumn.One,
  ]);
  expect(call?.[3]?.enableScripts).toBe(true);
  expect(call?.[3]?.localResourceRoots?.map((root) => root.fsPath)).toEqual([
    join(__dirname, '../media'),
    join(__dirname, '../src/views'),
  ]);
}

it('opens one panel, never auto-starts, reveals it and reopens after disposal', async () => {
  const start = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(() => undefined);
  const preview = new SimulatorPreview(makePreference());
  preview.open();
  const create = vi.mocked(vscode.window.createWebviewPanel);
  assertResourceScope(create.mock.calls[0]);
  const first = createdPanels[0];
  expect(first?.webview.html).toContain('nonce-');
  first?.message({ type: 'ready' });
  expect(first?.webview.postMessage).toHaveBeenCalledWith({
    type: 'status',
    status: 'stopped',
  });
  first?.message({ type: 'key', code: 999 });
  first?.message({ type: 'start' });
  await vi.waitFor(() =>
    expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
  );
  expect(start).not.toHaveBeenCalled();
  preview.open();
  expect(create).toHaveBeenCalledTimes(1);
  expect(first?.reveal).toHaveBeenCalledTimes(1);
  first?.dispose();
  preview.open();
  expect(create).toHaveBeenCalledTimes(2);
  preview.dispose();
  expect(createdPanels[1]?.dispose).toHaveBeenCalledTimes(1);
});

it('requires a trusted local recognized project and fixed built bridge before explicit launch', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-preview-'));
  const preview = new SimulatorPreview(makePreference());
  const launch = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(() => undefined);
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    ]);
    preview.open();
    const panel = createdPanels[0];
    if (!panel) throw new Error('Missing fixture panel');
    panel.message({ type: 'start' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'error',
      }),
    );
    expect(launch).not.toHaveBeenCalled();
    const dir = join(root, 'build', 'desktop-debug', 'simulator');
    await mkdir(dir, { recursive: true });
    const binary = join(
      dir,
      process.platform === 'win32'
        ? 'basalt_studio_bridge.exe'
        : 'basalt_studio_bridge',
    );
    await writeFile(binary, 'synthetic never executed');
    if (process.platform !== 'win32') await chmod(binary, 0o755);
    panel.message({ type: 'start' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    expect(launch.mock.calls[0]?.[0]).toContain('basalt_studio_bridge');
    expect(launch.mock.calls[0]?.[2]).toBe('diagnostics');
    const runSuite = vi
      .spyOn(BridgeSession.prototype, 'startSuite')
      .mockReturnValue(true);
    const cancelSuite = vi.spyOn(BridgeSession.prototype, 'cancelSuite');
    panel.message({
      type: 'runSuite',
      routes: [{ kind: 'draft', steps: [13] }],
    });
    expect(runSuite).not.toHaveBeenCalled();
    const routes = [{ kind: 'vertical' }, { kind: 'draft', steps: [128] }];
    panel.message({ type: 'runSuite', routes });
    expect(runSuite).toHaveBeenCalledWith(routes);
    panel.message({ type: 'cancelSuite' });
    expect(cancelSuite).toHaveBeenCalled();
    expect(panel.webview.postMessage).toHaveBeenCalledWith({
      type: 'diagnostics',
      snapshot: undefined,
      timeline: [],
      standby: {
        status: 'idle',
        failure: undefined,
        acknowledged: 0,
        total: 32,
        observations: [],
      },
      replay: { status: 'idle', completed: 0, total: 0, available: false },
      suite: { status: 'idle', rows: [], available: false },
      suiteComparison: { status: 'notRequested' },
    });
    panel.message({ type: 'stop' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'stopped',
      }),
    );
    panel.message({ type: 'startHardware' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(2));
    expect(launch.mock.calls[1]?.[2]).toBe('hardware');
    panel.message({ type: 'stop' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'stopped',
      }),
    );
    panel.message({ type: 'startEnergy' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(3));
    expect(launch.mock.calls[2]?.[2]).toBe('energy');
    panel.message({ type: 'stop' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'stopped',
      }),
    );
    const fingerprint = vi
      .spyOn(performance, 'buildFingerprint')
      .mockRejectedValueOnce(new Error('Unavailable'));
    vi.mocked(panel.webview.postMessage).mockClear();
    panel.message({ type: 'startPerformance' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'error',
      }),
    );
    expect(launch).toHaveBeenCalledTimes(3);
    // External rewrite during the awaited fingerprint must not launch stale provenance.
    fingerprint.mockImplementationOnce(async () => {
      await writeFile(binary, 'changed during fingerprint');
      return 'stale-fingerprint';
    });
    vi.mocked(panel.webview.postMessage).mockClear();
    panel.message({ type: 'startPerformance' });
    await vi.waitFor(() =>
      expect(panel.webview.postMessage).toHaveBeenCalledWith({
        type: 'status',
        status: 'error',
      }),
    );
    expect(launch).toHaveBeenCalledTimes(3);
    fingerprint.mockRestore();
    panel.message({ type: 'startPerformance' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(4));
    expect(launch.mock.calls[3]?.[2]).toBe('performance');
  } finally {
    preview.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('does not open when the workspace is untrusted', () => {
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  new SimulatorPreview(makePreference()).open();
  expect(vscode.window.createWebviewPanel).not.toHaveBeenCalled();
});

it('renders individual physical legends and the original Fn navigation positions', () => {
  const html = previewHtml('fixture');
  const expected = [
    ['49', '<b>1</b><em>!</em>'],
    ['59', '<b>;</b><em>:</em><s aria-hidden="true">▲</s>'],
    ['44', '<b>,</b><em>&lt;</em><s aria-hidden="true">◀</s>'],
    ['46', '<b>.</b><em>&gt;</em><s aria-hidden="true">▼</s>'],
    ['47', '<b>/</b><em>?</em><s aria-hidden="true">▶</s>'],
  ];
  for (const [code, legend] of expected) {
    expect(html).toContain(
      `data-key="${code}" ><span class="legend">${legend}</span>`,
    );
  }
  expect(html).toContain('class="stamp-adv">S3A');
  expect(html).toContain('class="stamp-classic">S3');
  expect(html.match(/class="legend"/g)).toHaveLength(56);
});

it('only saves explicit valid navigation, loads local state and does not auto-run', async () => {
  let saved: unknown;
  const store = {
    get: () => saved,
    update: vi.fn((_key: string, value: unknown) => {
      saved = value;
      return Promise.resolve();
    }),
  };
  const launch = vi.spyOn(BridgeSession.prototype, 'start');
  const preview = new SimulatorPreview(makePreference(), store);
  preview.open();
  const panel = createdPanels[0];
  panel?.message({ type: 'ready' });
  expect(store.update).not.toHaveBeenCalled();
  panel?.message({ type: 'saveReplay', steps: [13] });
  panel?.message({ type: 'saveReplay', steps: [128, 129, 130] });
  await vi.waitFor(() => expect(store.update).toHaveBeenCalledTimes(1));
  expect(saved).toEqual({ version: 1, steps: [128, 129, 130] });
  expect(launch).not.toHaveBeenCalled();
  panel?.dispose();
  const reopened = new SimulatorPreview(makePreference(), store);
  reopened.open();
  createdPanels[1]?.message({ type: 'loadReplay' });
  expect(createdPanels[1]?.webview.postMessage).toHaveBeenCalledWith({
    type: 'replaySaved',
    steps: [128, 129, 130],
    available: true,
  });
  expect(launch).not.toHaveBeenCalled();
  reopened.dispose();
});

it('reserves the project while fingerprinting and releases after cancelled preflight settles', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-preflight-'));
  const preview = new SimulatorPreview(makePreference());
  let finish: (fingerprint: string) => void = () => {};
  const fingerprint = vi
    .spyOn(performance, 'buildFingerprint')
    .mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
  const launch = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(() => undefined);
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    const dir = join(root, 'build', 'desktop-debug', 'simulator');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(
        dir,
        process.platform === 'win32'
          ? 'basalt_studio_bridge.exe'
          : 'basalt_studio_bridge',
      ),
      'fixture',
      { mode: 0o755 },
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    ]);
    preview.open();
    const panel = createdPanels[0];
    panel?.message({ type: 'startPerformance' });
    await vi.waitFor(() => expect(fingerprint).toHaveBeenCalledTimes(1));
    await perform('configure');
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    panel?.dispose();
    await perform('configure');
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    finish('fixture');
    await vi.waitFor(async () => {
      await perform('configure');
      expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
    });
    expect(launch).not.toHaveBeenCalled();
  } finally {
    finish('fixture');
    preview.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('keeps the disposed panel reservation until its child actually closes', async () => {
  const root = await mkdtemp(join(tmpdir(), 'studio-closing-'));
  const preview = new SimulatorPreview(makePreference());
  const owners = new Set<BridgeSession>();
  let close: () => void = () => {};
  const closed = new Promise<void>((resolve) => {
    close = resolve;
  });
  const launch = vi
    .spyOn(BridgeSession.prototype, 'start')
    .mockImplementation(function (this: BridgeSession) {
      owners.add(this);
    });
  vi.spyOn(BridgeSession.prototype, 'active', 'get').mockImplementation(
    function (this: BridgeSession) {
      return owners.has(this);
    },
  );
  vi.spyOn(BridgeSession.prototype, 'whenClosed').mockReturnValue(closed);
  vi.spyOn(BridgeSession.prototype, 'stop').mockResolvedValue();
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    const dir = join(root, 'build', 'desktop-debug', 'simulator');
    await mkdir(dir, { recursive: true });
    await writeFile(
      join(
        dir,
        process.platform === 'win32'
          ? 'basalt_studio_bridge.exe'
          : 'basalt_studio_bridge',
      ),
      'fixture',
      { mode: 0o755 },
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
    ]);
    preview.open();
    createdPanels[0]?.message({ type: 'start' });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(1));
    createdPanels[0]?.dispose();
    preview.open();
    createdPanels[1]?.message({ type: 'start' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
    );
    expect(launch).toHaveBeenCalledTimes(1);
    await perform('configure');
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    close();
    await closed;
    await perform('configure');
    expect(vscode.tasks.executeTask).toHaveBeenCalledTimes(1);
  } finally {
    close();
    preview.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
