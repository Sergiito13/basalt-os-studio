import { randomBytes } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';

import * as vscode from 'vscode';

import { type Appearance, type AppearancePreference } from '../core/appearance';
import type { SimulatorEvidence } from '../core/diagnosticReport';
import { type PreviewAction, previewAction } from '../simulator/bridgeProtocol';
import {
  type BridgeMode,
  BridgeSession,
  type BridgeStatus,
} from '../simulator/bridgeSession';
import {
  planSimulator,
  type SimulatorPlan,
} from '../simulator/desktopSimulator';
import {
  type DiagnosticCommand,
  type DiagnosticSnapshot,
  eventNames,
} from '../simulator/diagnostics';
import { EnergyTimeline } from '../simulator/energy';
import {
  buildFingerprint,
  PerformanceComparison,
} from '../simulator/performance';
import {
  type ProjectReservation,
  recognized,
  reserveProject,
  selectProject,
  stillOpen,
} from '../simulator/simulatorCommands';
import {
  ReplaySequenceStore,
  type ReplayStorage,
} from '../simulator/testReplay';
import {
  SuiteVisualComparison,
  VisualRegression,
} from '../simulator/visualRegression';
import { previewHtml } from './previewHtml';

const startModes = {
  start: 'diagnostics',
  startHardware: 'hardware',
  startEnergy: 'energy',
  startStandby: 'standby',
  startStorage: 'storage',
  startStorageFile: 'storageExercise',
  startPerformance: 'performance',
  startCapabilities: 'capabilities',
  startRecoveryInterrupted: 'recoveryInterrupted',
  startRecoveryCorrupt: 'recoveryCorrupt',
  startRecoveryStable: 'recoveryStable',
} as const;

function isStartMode(type: string): type is keyof typeof startModes {
  return Object.hasOwn(startModes, type);
}

async function availableFolder(
  folder: vscode.WorkspaceFolder | undefined,
): Promise<boolean> {
  return (
    folder !== undefined && stillOpen(folder) && (await recognized(folder))
  );
}

/** A single panel owns an explicit, trusted, disposable local simulator session. */
export class SimulatorPreview implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private session: BridgeSession | undefined;
  private folder: vscode.WorkspaceFolder | undefined;
  private latest: string | undefined;
  private diagnostics: DiagnosticSnapshot | undefined;
  private diagnosticObservedAt = 0;
  private generation = 0;
  private selecting = false;
  private mode: BridgeMode = 'diagnostics';
  private readonly performanceComparison = new PerformanceComparison();
  private performanceBuild = '';
  private measuringPerformance = false;
  private readonly energyTimeline = new EnergyTimeline();
  private readonly visualRegression = new VisualRegression();
  private readonly suiteComparison = new SuiteVisualComparison();

  private readonly replayStore: ReplaySequenceStore;

  constructor(
    private readonly appearance: AppearancePreference,
    storage?: ReplayStorage,
  ) {
    this.replayStore = new ReplaySequenceStore(storage);
  }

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
      {
        enableScripts: true,
        localResourceRoots: [
          vscode.Uri.file(join(__dirname, '../../media')),
          vscode.Uri.file(__dirname),
        ],
      },
    );
    this.panel = panel;
    let posting = false;
    let lastPosted: string | undefined;
    const session = new BridgeSession(
      (status) => {
        if (this.session !== session) return;
        if (status !== 'running') {
          this.latest = undefined;
          lastPosted = undefined;
          this.diagnostics = undefined;
          this.energyTimeline.reset();
          if (this.measuringPerformance) {
            this.measuringPerformance = false;
            this.sendPerformance();
          }
          this.sendDiagnostics();
        }
        this.sendStatus(status);
        this.sendVisual();
      },
      (frame, diagnostics) => {
        if (this.session !== session) return;
        const unchanged = diagnostics?.energy && lastPosted === frame;
        this.observeFrame(frame, diagnostics);
        this.observeEnergy(diagnostics);
        if (this.shouldPostDiagnostics(panel.visible, posting))
          this.sendDiagnostics();
        if (panel.visible && !posting) {
          posting = true;
          if (unchanged) {
            posting = false;
            return;
          }
          void panel.webview.postMessage({ type: 'frame', frame }).then(
            (delivered) => {
              if (
                delivered &&
                this.session === session &&
                session.state === 'running'
              )
                lastPosted = frame;
              posting = false;
            },
            () => {
              posting = false;
            },
          );
        }
      },
      undefined,
      (result) => {
        if (this.session !== session) return;
        this.measuringPerformance = false;
        if (result && this.performanceBuild)
          this.performanceComparison.observe(this.performanceBuild, result);
        this.sendPerformance();
      },
    );
    this.session = session;
    panel.webview.html = previewHtml(
      randomBytes(16).toString('hex'),
      this.appearance.value,
      {
        script: panel.webview
          .asWebviewUri(vscode.Uri.file(join(__dirname, 'advScene.js')))
          .toString(),
        model: panel.webview
          .asWebviewUri(
            vscode.Uri.file(join(__dirname, '../../media/cardputer-adv.stl')),
          )
          .toString(),
        source: panel.webview.cspSource,
      },
    );
    panel.webview.onDidReceiveMessage((value: unknown) => {
      if (this.session !== session) return;
      const action = previewAction(value);
      if (action)
        void this.handle(action).catch(() => this.sendStatus('error'));
    });
    panel.onDidChangeViewState(() => {
      if (!panel.visible) lastPosted = undefined;
      session.setVisible(panel.visible);
      this.sendDiagnostics();
    });
    panel.onDidDispose(() => {
      this.generation++;
      this.selecting = false;
      this.panel = undefined;
      this.session = undefined;
      this.folder = undefined;
      this.latest = undefined;
      this.energyTimeline.reset();
      this.visualRegression.clear();
      this.suiteComparison.reset();
      this.measuringPerformance = false;
      void session.stop();
    });
  }

  private observeEnergy(diagnostics?: DiagnosticSnapshot): void {
    if (diagnostics?.energy && !diagnostics.bootStep)
      this.energyTimeline.observe(diagnostics.energy);
  }
  private shouldPostDiagnostics(visible: boolean, posting: boolean): boolean {
    return (
      visible &&
      (!posting || this.mode === 'standby' || this.mode === 'storageExercise')
    );
  }
  private sendPerformance(): void {
    void this.panel?.webview.postMessage({
      type: 'performance',
      measuring: this.measuringPerformance,
      latest: this.performanceComparison.latest,
      previous: this.performanceComparison.previous,
    });
  }

  private sendDiagnostics(): void {
    this.suiteComparison.observe(
      this.session?.suiteSnapshot.status,
      this.visualRegression,
    );
    void this.panel?.webview.postMessage({
      type: 'diagnostics',
      snapshot: this.diagnostics,
      timeline: this.energyTimeline.events,
      standby: this.session?.standbySnapshot,
      ...(this.mode === 'storageExercise' && this.session
        ? { storageFile: this.session.storageFileSnapshot }
        : {}),
      replay: this.session?.replaySnapshot,
      suite: this.session?.suiteSnapshot,
      suiteComparison: this.suiteComparison.snapshot,
    });
  }

  private async exportDiagnostics(): Promise<void> {
    const snapshot = this.diagnostics;
    if (!snapshot) return;
    const target = await vscode.window.showSaveDialog({
      filters: { JSON: ['json'] },
      saveLabel: 'Export local simulator diagnostics',
    });
    if (!target || target.scheme !== 'file') return;
    const data = {
      version: 1,
      source: 'RAM-only simulator',
      ram: 'unavailable',
      flash: 'unavailable',
      ...snapshot,
      events: snapshot.events.map(({ seconds, code }) => ({
        seconds,
        code,
        name: eventNames[code],
      })),
    };
    await vscode.workspace.fs.writeFile(
      target,
      Buffer.from(JSON.stringify(data, null, 2)),
    );
  }

  private sendStatus(status: BridgeStatus): void {
    void this.panel?.webview.postMessage({ type: 'status', status });
  }

  /** Revalidate a stable folder and build on every explicit start/restart. */
  private async prepare(
    preferred: vscode.WorkspaceFolder | undefined,
    token: number,
  ) {
    const folder = preferred ?? (await selectProject());
    if (token !== this.generation) return undefined;
    const valid = await availableFolder(folder);
    if (token !== this.generation) return undefined;
    if (!folder || !valid) {
      this.sendStatus('stopped');
      return undefined;
    }
    return folder;
  }

  private canStartMode(mode: BridgeMode): boolean {
    return (
      (mode !== 'standby' && mode !== 'storageExercise') ||
      this.panel?.visible === true
    );
  }
  private canStart(
    session: BridgeSession | undefined,
    mode: BridgeMode,
  ): session is BridgeSession {
    return (
      !!session &&
      !this.selecting &&
      !session.active &&
      vscode.workspace.isTrusted &&
      this.canStartMode(mode)
    );
  }
  private async start(
    preferred?: vscode.WorkspaceFolder,
    mode: BridgeMode = 'diagnostics',
  ): Promise<void> {
    const session = this.session;
    if (!this.canStart(session, mode)) return;
    this.selecting = true;
    const token = ++this.generation;
    this.sendStatus('starting');
    try {
      const folder = await this.prepare(preferred, token);
      if (!folder) return;
      const lease = await reserveProject(folder);
      if (!lease) {
        if (token === this.generation) this.unavailable();
        return;
      }
      await this.launchReserved(session, folder, lease, mode, token);
    } finally {
      if (token === this.generation) this.selecting = false;
    }
  }

  private unavailable(): void {
    void vscode.window.showWarningMessage(
      'Stop any simulator task, then Configure and Build embedded simulator (requires BasaltOS Studio bridge).',
    );
    this.sendStatus('error');
  }

  private async launchPlan(
    folder: vscode.WorkspaceFolder,
    lease: ProjectReservation,
    token: number,
  ) {
    if (token !== this.generation) return undefined;
    this.folder = folder;
    const plan = await planSimulator(
      folder.uri.fsPath,
      process.platform,
      'launchBridge',
    );
    if (token !== this.generation) return undefined;
    if (
      !stillOpen(folder) ||
      plan.kind !== 'ready' ||
      !lease.matches(plan.cwd)
    ) {
      this.unavailable();
      return undefined;
    }
    return plan;
  }

  private async prepareLaunch(
    folder: vscode.WorkspaceFolder,
    lease: ProjectReservation,
    mode: BridgeMode,
    token: number,
    plan: Extract<SimulatorPlan, { kind: 'ready' }>,
  ) {
    try {
      const before = await this.executableIdentity(plan.command);
      if (!(await this.preparePerformance(mode, plan.command, token)))
        return undefined;
      const final = await this.launchPlan(folder, lease, token);
      if (!final) return undefined;
      if (
        final.command !== plan.command ||
        before !== (await this.executableIdentity(final.command))
      ) {
        if (this.validGeneration(token)) this.unavailable();
        return undefined;
      }
      return this.validGeneration(token) ? final : undefined;
    } catch {
      if (this.validGeneration(token)) this.unavailable();
      return undefined;
    }
  }

  private async executableIdentity(command: string): Promise<string> {
    const info = await lstat(command);
    if (!info.isFile() || info.isSymbolicLink())
      throw new Error('Bridge executable unavailable');
    return [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(
      ':',
    );
  }
  private async launchReserved(
    session: BridgeSession,
    folder: vscode.WorkspaceFolder,
    lease: ProjectReservation,
    mode: BridgeMode,
    token: number,
  ): Promise<void> {
    let close: Promise<void> | undefined;
    try {
      const plan = await this.launchPlan(folder, lease, token);
      if (!plan || token !== this.generation) return;
      this.mode = mode;
      const ready = await this.prepareLaunch(folder, lease, mode, token, plan);
      if (!ready || token !== this.generation) return;
      if (!this.canStartMode(mode)) {
        this.sendStatus(session.state);
        return;
      }
      this.visualRegression.start(folder.uri.toString());
      this.suiteComparison.reset();
      try {
        session.start(ready.command, ready.cwd, mode);
      } finally {
        if (session.active) close = session.whenClosed();
        if (close && mode === 'performance') {
          this.measuringPerformance = true;
          this.sendPerformance();
        }
      }
    } finally {
      if (close) void close.then(() => lease.release());
      else lease.release();
    }
  }
  private validGeneration(token: number): boolean {
    return token === this.generation && !!this.folder && stillOpen(this.folder);
  }

  private async preparePerformance(
    mode: BridgeMode,
    command: string,
    token: number,
  ): Promise<boolean> {
    if (!this.validGeneration(token)) return false;
    if (mode !== 'performance') return true;
    try {
      const build = await buildFingerprint(command);
      if (!this.validGeneration(token)) return false;
      this.performanceBuild = build;
      return true;
    } catch {
      if (this.validGeneration(token)) {
        this.sendStatus('error');
        void vscode.window.showWarningMessage(
          'Could not read the bridge executable for measurement. Rebuild the desktop bridge and retry.',
        );
      }
      return false;
    }
  }

  private resync(session: BridgeSession): void {
    void this.panel?.webview.postMessage({
      type: 'appearance',
      appearance: this.appearance.value,
    });
    this.sendStatus(this.selecting ? 'starting' : session.state);
    this.sendDiagnostics();
    this.sendPerformance();
    this.sendVisual();
    if (this.latest)
      void this.panel?.webview.postMessage({
        type: 'frame',
        frame: this.latest,
      });
  }

  private async stop(session: BridgeSession): Promise<void> {
    this.generation++;
    this.selecting = false;
    await session.stop();
    if (this.session === session) this.sendStatus(session.state);
  }

  private async restart(session: BridgeSession): Promise<void> {
    if (session.state !== 'running') return;
    const token = ++this.generation;
    const folder = this.folder;
    await session.stop();
    if (token === this.generation && this.session === session)
      await this.start(folder, this.mode);
  }

  private key(session: BridgeSession, code: number): void {
    if (this.folder && stillOpen(this.folder)) {
      const allowed = this.visualRegression.allowed;
      this.visualRegression.input(code);
      session.key(code);
      if (this.mode === 'standby' || this.mode === 'storageExercise')
        this.sendDiagnostics();
      if (allowed !== this.visualRegression.allowed) this.sendVisual();
    }
  }

  private async changeAppearance(value: Appearance): Promise<void> {
    try {
      await this.appearance.set(value);
    } catch {
      void vscode.window.showWarningMessage(
        'Simulator appearance could not be saved. The current appearance remains active.',
      );
    }
  }

  private inject(session: BridgeSession, code: DiagnosticCommand): void {
    if (this.folder && stillOpen(this.folder)) session.diagnostic(code);
  }

  private observeFrame(frame: string, diagnostics?: DiagnosticSnapshot): void {
    const bootCompleted =
      this.diagnostics?.bootStep !== 0 && diagnostics?.bootStep === 0;
    this.latest = frame;
    this.diagnostics = diagnostics;
    if (diagnostics) this.diagnosticObservedAt = Date.now();
    if (
      this.suiteComparison.observe(
        this.session?.suiteSnapshot.status,
        this.visualRegression,
        frame,
      ) ||
      bootCompleted
    )
      this.sendVisual();
  }

  private captureReady(): boolean {
    return (
      this.session?.state === 'running' && this.diagnostics?.bootStep === 0
    );
  }

  private sendVisual(): void {
    const lab = this.visualRegression;
    void this.panel?.webview.postMessage({
      type: 'visual',
      baseline: lab.baseline,
      current: lab.current,
      result: lab.result,
      allowed: lab.allowed && this.captureReady(),
    });
  }

  private captureVisual(kind: 'baseline' | 'current'): void {
    if (
      !vscode.workspace.isTrusted ||
      !this.panel?.visible ||
      !this.captureReady() ||
      !this.folder ||
      !stillOpen(this.folder)
    )
      return;
    if (!this.visualRegression.capture(kind, this.latest)) {
      void vscode.window.showWarningMessage(
        'Capture unavailable. Start a fresh demo and navigate without entering text.',
      );
    }
    this.sendVisual();
  }

  private sendReplaySaved(): void {
    void this.panel?.webview.postMessage({
      type: 'replaySaved',
      steps: this.replayStore.load(),
      available: this.replayStore.available,
    });
  }

  private async saveReplay(steps: unknown): Promise<void> {
    const panel = this.panel;
    if (!panel) return;
    if (
      !panel.visible ||
      !vscode.workspace.isTrusted ||
      this.session?.replaySnapshot.status === 'running' ||
      this.session?.suiteSnapshot.status === 'running'
    ) {
      void panel.webview.postMessage({ type: 'replaySaveFailed' });
      return;
    }
    const saved = await this.replayStore.save(steps);
    if (panel !== this.panel) return;
    if (saved) this.sendReplaySaved();
    else void panel.webview.postMessage({ type: 'replaySaveFailed' });
  }

  private runReplay(session: BridgeSession, action: PreviewAction): void {
    if (!this.folder || !stillOpen(this.folder) || !vscode.workspace.isTrusted)
      return;
    if (action.type === 'runReplay') session.startCustomReplay(action.steps);
    else
      session.startReplay(
        action.type === 'replayVertical' ? 'vertical' : 'horizontal',
      );
  }

  private handleReplay(session: BridgeSession, action: PreviewAction): boolean {
    if (action.type === 'loadReplay') {
      this.sendReplaySaved();
      return true;
    }
    if (action.type === 'saveReplay') {
      void this.saveReplay(action.steps);
      return true;
    }
    if (
      action.type === 'runReplay' ||
      action.type === 'replayVertical' ||
      action.type === 'replayHorizontal'
    ) {
      this.runReplay(session, action);
      this.sendDiagnostics();
      return true;
    }
    if (action.type === 'cancelReplay') {
      session.cancelReplay();
      this.sendDiagnostics();
      return true;
    }
    return false;
  }

  private handleSuite(session: BridgeSession, action: PreviewAction): boolean {
    if (action.type === 'runSuite') {
      if (
        this.panel?.visible &&
        this.folder &&
        stillOpen(this.folder) &&
        vscode.workspace.isTrusted &&
        session.startSuite(action.routes)
      )
        this.suiteComparison.start(
          action.compare === true,
          this.visualRegression,
        );
      this.sendDiagnostics();
      return true;
    }
    if (action.type === 'cancelSuite') {
      session.cancelSuite();
      this.sendDiagnostics();
      return true;
    }
    return false;
  }

  private handleVisual(action: PreviewAction): boolean {
    switch (action.type) {
      case 'visualBaseline':
        this.captureVisual('baseline');
        return true;
      case 'visualCurrent':
        this.captureVisual('current');
        return true;
      case 'visualClear':
        this.visualRegression.clearSnapshots();
        this.sendVisual();
        return true;
      default:
        return false;
    }
  }

  private hasOpenFolder(): boolean {
    return !!this.folder && stillOpen(this.folder);
  }
  private async handleAuxiliary(
    session: BridgeSession,
    action: PreviewAction,
  ): Promise<void> {
    if (action.type === 'cancelStorageFile') {
      session.cancelStorageFile();
      this.sendDiagnostics();
      return;
    }
    if (action.type === 'cancelStandby') {
      session.cancelStandby();
      this.sendDiagnostics();
      return;
    }
    if (action.type === 'diagnostic') this.inject(session, action.code);
    if (action.type === 'energy' && this.hasOpenFolder())
      session.energy(action.code);
    if (action.type === 'storage' && this.hasOpenFolder())
      session.storage(action.code);
    if (action.type === 'exportDiagnostics') await this.exportDiagnostics();
    if (action.type === 'appearance')
      await this.changeAppearance(action.appearance);
  }
  private async handle(action: PreviewAction): Promise<void> {
    const session = this.session;
    if (!session) return;
    if (
      this.handleReplay(session, action) ||
      this.handleSuite(session, action) ||
      this.handleVisual(action)
    )
      return;
    if (isStartMode(action.type)) {
      await this.start(undefined, startModes[action.type]);
      return;
    }
    switch (action.type) {
      case 'ready':
        this.resync(session);
        this.sendReplaySaved();
        break;

      case 'stop':
        await this.stop(session);
        break;
      case 'restart':
        await this.restart(session);
        break;
      case 'key':
        this.key(session, action.code);
        break;
      default:
        await this.handleAuxiliary(session, action);
        break;
    }
  }

  workspaceChanged(): void {
    if (this.folder && !stillOpen(this.folder)) {
      this.generation++;
      this.selecting = false;
      this.folder = undefined;
      this.visualRegression.clear();
      this.suiteComparison.reset();
      this.sendVisual();
      void this.session?.stop();
    }
  }

  reportEvidence(
    folder: vscode.WorkspaceFolder,
  ): SimulatorEvidence | undefined {
    if (
      !stillOpen(folder) ||
      !this.usesProject(folder) ||
      this.session?.state !== 'running' ||
      !this.diagnostics
    )
      return;
    return {
      capturedAt: this.diagnosticObservedAt,
      mode: this.mode,
      diagnostic: this.diagnostics,
    };
  }

  usesProject(folder: vscode.WorkspaceFolder): boolean {
    return (
      this.session?.active === true &&
      this.folder?.uri.toString() === folder.uri.toString()
    );
  }

  dispose(): void {
    this.panel?.dispose();
  }
}
