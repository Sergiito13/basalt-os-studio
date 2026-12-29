import { randomBytes } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

import * as vscode from 'vscode';

import {
  emptyQuery,
  exportSerial,
  parseQuery,
  type SerialQuery,
  type SerialView,
} from '../serial/serialAnalyzer';
import { serialAnalyzerHtml } from './serialAnalyzerHtml';

type Action = 'ready' | 'demo' | 'connect' | 'disconnect' | 'clear' | 'export';
type Descriptor = { type: Action } | { type: 'query'; query: SerialQuery };
const actions: readonly Action[] = [
  'ready',
  'demo',
  'connect',
  'disconnect',
  'clear',
  'export',
];
function isAction(value: unknown): value is Action {
  return actions.some((item) => item === value);
}
function action(value: unknown): Descriptor | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined;
  const row = value as Record<string, unknown>;
  if (row.type === 'query') {
    const query = parseQuery(row);
    return query ? { type: 'query', query } : undefined;
  }
  return isAction(row.type) ? { type: row.type } : undefined;
}

type Controls = {
  view(query: SerialQuery): SerialView;
  busy(): boolean;
  demo(): void;
  connect(): Promise<void>;
  disconnect(): void;
  clear(): void;
  close(): void;
};

type PanelState = {
  panel: vscode.WebviewPanel;
  query: SerialQuery;
  posting: boolean;
  dirty: boolean;
  ready: boolean;
  exporting: boolean;
  generation: number;
  last?: SerialView;
};
export class SerialAnalyzerPanel implements vscode.Disposable {
  private state: PanelState | undefined;
  constructor(private readonly controls: Controls) {}
  open(): void {
    if (!vscode.workspace.isTrusted || vscode.env.remoteName) return;
    if (this.state) {
      this.state.panel.reveal();
      return;
    }
    const panel = vscode.window.createWebviewPanel(
      'basaltStudio.serialAnalyzer',
      'USB Serial Analyzer',
      vscode.ViewColumn.One,
      { enableScripts: true, localResourceRoots: [] },
    );
    const state: PanelState = {
      panel,
      query: emptyQuery(),
      posting: false,
      dirty: false,
      ready: false,
      exporting: false,
      generation: 0,
    };
    this.state = state;
    panel.webview.html = serialAnalyzerHtml(randomBytes(16).toString('hex'));
    const messages = panel.webview.onDidReceiveMessage((value: unknown) => {
      void this.handle(state, value).catch(() => this.warn());
    });
    const visibility = panel.onDidChangeViewState(() => this.refresh());
    panel.onDidDispose(() => {
      messages.dispose();
      visibility.dispose();
      if (this.state !== state) return;
      this.state = undefined;
      this.controls.close();
    });
  }
  private allowed(state: PanelState): boolean {
    return (
      this.state === state &&
      vscode.workspace.isTrusted &&
      !vscode.env.remoteName
    );
  }
  private warn(): void {
    void vscode.window.showWarningMessage(
      'Serial analyzer action unavailable. No device write was performed.',
    );
  }
  /** At most one outbound frame; while hidden no snapshots are sent. */
  refresh(): void {
    const state = this.state;
    if (!state || !this.allowed(state) || !state.ready || !state.panel.visible)
      return;
    state.dirty = true;
    if (!state.posting) void this.post(state);
  }
  private async post(state: PanelState): Promise<void> {
    state.posting = true;
    state.dirty = false;
    const generation = state.generation;
    try {
      const view = this.controls.view(state.query);
      const delivered = await state.panel.webview.postMessage({
        type: 'view',
        ...view,
        busy: this.controls.busy(),
      });
      if (delivered && this.allowed(state) && generation === state.generation)
        state.last = view;
    } catch {
      /* The panel may have closed; no log data is written to diagnostics. */
    } finally {
      state.posting = false;
      if (state.dirty && this.allowed(state) && state.panel.visible)
        void this.post(state);
    }
  }
  private async handle(state: PanelState, value: unknown): Promise<void> {
    const selected = action(value);
    if (!selected || !this.allowed(state)) return;
    if (selected.type === 'query') {
      state.query = selected.query;
      this.refresh();
      return;
    }
    switch (selected.type) {
      case 'ready':
        state.ready = true;
        state.query = emptyQuery();
        this.invalidate(state);
        this.refresh();
        return;
      case 'demo':
        this.invalidate(state);
        this.controls.demo();
        return;
      case 'connect':
        this.invalidate(state);
        await this.controls.connect();
        return;
      case 'disconnect':
        this.invalidate(state);
        this.controls.disconnect();
        return;
      case 'clear':
        this.invalidate(state);
        this.controls.clear();
        return;
      case 'export':
        await this.export(state);
        return;
    }
  }
  private invalidate(state: PanelState): void {
    state.generation++;
    delete state.last;
  }
  private async export(state: PanelState): Promise<void> {
    // Use the last actually delivered filtered view, never hidden rows.
    const view = state.last;
    if (state.exporting || !view || !view.rows.length) return;
    state.exporting = true;
    try {
      await this.exportView(state, view, state.generation);
    } finally {
      state.exporting = false;
    }
  }
  private async exportView(
    state: PanelState,
    view: SerialView,
    generation: number,
  ): Promise<void> {
    const confirmed = await vscode.window.showWarningMessage(
      'Export only the shown serial lines? Live logs may contain private data.',
      { modal: true },
      { title: 'Export shown lines' },
    );
    if (
      confirmed?.title !== 'Export shown lines' ||
      !this.allowed(state) ||
      state.generation !== generation
    )
      return;
    const target = await vscode.window.showSaveDialog({
      saveLabel: 'Save filtered serial text',
      filters: { Text: ['txt'] },
    });
    if (
      !target ||
      target.scheme !== 'file' ||
      !this.allowed(state) ||
      state.generation !== generation
    )
      return;
    // Explicit local path; never replace any existing file.
    await writeFile(target.fsPath, exportSerial(view), {
      encoding: 'utf8',
      flag: 'wx',
      mode: 0o600,
    });
    void vscode.window.showInformationMessage(
      'Filtered serial text saved locally.',
    );
  }
  dispose(): void {
    this.state?.panel.dispose();
  }
}
