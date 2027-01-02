import { type ChildProcessWithoutNullStreams, spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';

import { FrameReader, isKey } from './bridgeProtocol';
import {
  type DiagnosticCommand,
  type DiagnosticSnapshot,
  isDiagnosticCommand,
} from './diagnostics';
import { type EnergyCommand, isEnergyCommand } from './energy';
import { type PerformanceResult, PerformanceRun } from './performance';
import { RegressionSuite } from './regressionSuite';
import { StandbyRun } from './standbyRun';
import { isStorageCommand, type StorageCommand } from './storage';
import { StorageFileRun } from './storageFileRun';
import { type ReplayPreset, TestReplay } from './testReplay';

export type BridgeStatus =
  'stopped' | 'starting' | 'running' | 'stopping' | 'error';
export type BridgeMode =
  | 'diagnostics'
  | 'hardware'
  | 'energy'
  | 'standby'
  | 'storage'
  | 'storageExercise'
  | 'capabilities'
  | 'performance'
  | 'recoveryInterrupted'
  | 'recoveryCorrupt'
  | 'recoveryStable';
type Launch = (
  command: string,
  cwd: string,
  mode?: BridgeMode,
) => ChildProcessWithoutNullStreams;

export function spawnBridge(
  command: string,
  cwd: string,
  mode: BridgeMode = 'diagnostics',
): ChildProcessWithoutNullStreams {
  const args = {
    diagnostics: '--diagnostics',
    hardware: '--hardware-check',
    energy: '--energy-lab',
    storage: '--storage-lab',
    storageExercise: '--storage-lab',
    capabilities: '--capabilities-lab',
    performance: '--performance-lab',
    recoveryInterrupted: '--recovery-interrupted',
    recoveryCorrupt: '--recovery-corrupt',
    recoveryStable: '--recovery-stable',
  } as const;
  return spawn(command, mode === 'standby' ? [] : [args[mode]], {
    cwd,
    shell: false,
    windowsHide: true,
    stdio: 'pipe',
  });
}

/** Owns exactly one local bridge process. One request may be outstanding. */
export class BridgeSession {
  private child: ChildProcessWithoutNullStreams | undefined;
  private closed: Promise<void> = Promise.resolve();
  private termination: Promise<void> | undefined;
  private reader = new FrameReader();
  private timer: ReturnType<typeof setInterval> | undefined;
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private awaiting = false;
  private readonly queue: number[] = [];
  private visible = true;
  private current: BridgeStatus = 'stopped';
  private benchmark = new PerformanceRun();
  private requestStarted: number | undefined;
  private mode: BridgeMode = 'diagnostics';
  private replay = new TestReplay();
  private suite = new RegressionSuite();
  private standby = new StandbyRun();
  private storageFile = new StorageFileRun();

  constructor(
    private readonly status: (status: BridgeStatus) => void,
    private readonly frame: (
      frame: string,
      diagnostics?: DiagnosticSnapshot,
    ) => void,
    private readonly launch: Launch = spawnBridge,
    private readonly results: (result?: PerformanceResult) => void = () => {},
  ) {}

  get state(): BridgeStatus {
    return this.current;
  }
  get active(): boolean {
    return this.child !== undefined;
  }
  whenClosed(): Promise<void> {
    return this.closed;
  }
  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) {
      this.queue.length = 0;
      this.cancelNavigation();
      this.standby.cancel();
      this.storageFile.cancel();
    }
    if (!visible && this.mode === 'performance' && !this.benchmark.done) {
      this.benchmark.cancel();
      this.results();
    }
  }

  private change(status: BridgeStatus): void {
    this.current = status;
    this.status(status);
  }

  start(command: string, cwd: string, mode: BridgeMode = 'diagnostics'): void {
    if (
      this.child ||
      ((mode === 'standby' || mode === 'storageExercise') && !this.visible)
    )
      return;
    this.termination = undefined;
    this.reader = new FrameReader();
    this.replay = new TestReplay();
    this.suite = new RegressionSuite();
    this.mode = mode;
    this.standby = new StandbyRun();
    if (mode === 'standby') this.standby.start();
    this.storageFile = new StorageFileRun();
    if (mode === 'storageExercise') this.storageFile.start();
    this.benchmark = new PerformanceRun();
    this.requestStarted = undefined;
    let child: ChildProcessWithoutNullStreams;
    try {
      child = this.launch(command, cwd, mode);
    } catch {
      this.standby.fail('bridge');
      this.storageFile.fail('bridge');
      this.change('error');
      return;
    }
    this.child = child;
    this.closed = new Promise((resolve) => {
      child.once('close', (code) => {
        if (this.current !== 'stopping') {
          this.suite.fail('bridge');
          this.standby.fail('bridge');
          this.storageFile.fail('bridge');
        }
        this.clear();
        this.child = undefined;
        if (this.current !== 'error')
          this.change(
            this.current === 'stopping' || code === 0 ? 'stopped' : 'error',
          );
        resolve();
      });
    });
    const failed = () => {
      if (this.child === child) this.fail();
    };
    child.on('error', failed);
    child.stdin.on('error', failed);
    child.stderr.resume(); // Deliberately discard external output; never surface paths or logs.
    child.stdout.on('data', (data: Buffer) => {
      if (this.child === child) this.receive(data);
    });
    this.change('starting');
    this.waitFrame();
    this.timer = setInterval(
      () => {
        if (
          this.visible &&
          this.current === 'running' &&
          !this.awaiting &&
          !this.queue.length &&
          !(this.mode === 'performance' && this.benchmark.done)
        )
          this.poll();
      },
      mode === 'storageExercise' ? 50 : 250,
    );
  }

  get standbySnapshot() {
    return this.standby.snapshot;
  }
  cancelStandby(): void {
    this.standby.cancel();
  }
  get storageFileSnapshot() {
    return this.storageFile.snapshot;
  }
  cancelStorageFile(): void {
    this.storageFile.cancel();
  }
  get replaySnapshot() {
    return {
      ...this.replay.snapshot,
      available: this.replayAvailable() && !this.suite.active,
    };
  }
  get suiteSnapshot() {
    return {
      ...this.suite.snapshot,
      available:
        this.replayAvailable() &&
        !this.replay.active &&
        !this.suite.active &&
        !this.queue.length,
    };
  }
  startSuite(routes: unknown): boolean {
    return this.suiteSnapshot.available && this.suite.start(routes);
  }
  cancelSuite(): void {
    this.suite.cancel();
  }
  private replayAvailable(): boolean {
    const snapshot = this.reader.diagnostics;
    return (
      this.mode === 'diagnostics' &&
      this.visible &&
      this.current === 'running' &&
      !!snapshot &&
      !snapshot.bootStep &&
      !snapshot.faults &&
      !snapshot.degraded
    );
  }
  startReplay(preset: ReplayPreset): boolean {
    return (
      this.replaySnapshot.available &&
      !this.queue.length &&
      this.replay.start(preset)
    );
  }
  startCustomReplay(steps: unknown): boolean {
    return (
      this.replaySnapshot.available &&
      !this.queue.length &&
      this.replay.startCustom(steps)
    );
  }
  cancelReplay(): void {
    this.replay.cancel();
  }
  private cancelNavigation(): void {
    this.cancelReplay();
    this.cancelSuite();
  }
  private validateNavigation(): void {
    if (!this.replayAvailable()) {
      this.cancelReplay();
      this.suite.fail('diagnostics');
    }
  }
  private observeReplay(): void {
    this.validateNavigation();
    this.replay.acknowledge();
    this.suite.acknowledge();
  }
  private pollFixed(): boolean {
    if (this.mode === 'standby') {
      const code = this.standby.next();
      if (code !== undefined) this.request(code);
      return true;
    }
    if (this.mode === 'storageExercise') {
      const code = this.storageFile.next();
      if (code !== undefined) this.request(code);
      else if (this.storageFile.active && this.reader.diagnostics?.bootStep)
        this.request(1);
      return true;
    }
    return false;
  }
  private poll(): void {
    if (this.pollFixed()) return;
    this.validateNavigation();
    const key = this.suite.active ? this.suite.next() : this.replay.next();
    if (key !== undefined) this.request(key);
    else if (!this.replay.active && !this.suite.active) this.request(1);
  }

  private enqueue(code: number): void {
    this.cancelNavigation();
    this.queue.push(code);
    this.drain();
  }

  key(code: number): void {
    if (this.mode === 'storageExercise') {
      if (isKey(code)) this.storageFile.cancel();
      return;
    }
    if (this.mode === 'standby') {
      if (isKey(code)) this.standby.cancel();
      return;
    }
    if (
      this.mode === 'performance' ||
      !isKey(code) ||
      this.current !== 'running' ||
      !this.visible ||
      this.queue.length >= 16
    )
      return;
    this.enqueue(code);
  }

  diagnostic(code: DiagnosticCommand): void {
    if (
      !isDiagnosticCommand(code) ||
      this.mode === 'performance' ||
      this.mode === 'energy' ||
      this.storageMode() ||
      !this.reader.diagnostics ||
      this.reader.diagnostics.bootStep ||
      this.current !== 'running' ||
      !this.visible ||
      this.queue.length >= 16
    )
      return;
    this.enqueue(code);
  }

  energy(code: EnergyCommand): void {
    if (isEnergyCommand(code)) this.labCommand('energy', code);
  }

  storage(code: StorageCommand): void {
    if (isStorageCommand(code)) this.labCommand('storage', code);
  }

  private labCommand(mode: 'energy' | 'storage', code: number): void {
    if (
      this.mode !== mode ||
      !this.reader.diagnostics?.[mode] ||
      this.reader.diagnostics.bootStep ||
      this.current !== 'running' ||
      !this.visible ||
      this.queue.length >= 16
    )
      return;
    this.enqueue(code);
  }

  stop(): Promise<void> {
    if (!this.child) return this.closed;
    if (this.current !== 'stopping' && this.current !== 'error') {
      this.cancelNavigation();
      this.change('stopping');
      this.clear();
    }
    return this.terminate();
  }

  private clear(): void {
    this.standby.cancel();
    this.storageFile.cancel();
    this.cancelNavigation();
    clearInterval(this.timer);
    clearTimeout(this.deadline);
    this.queue.length = 0;
    this.awaiting = false;
  }

  private fail(): void {
    if (!this.child || this.current === 'stopping' || this.current === 'error')
      return;
    this.suite.fail('bridge');
    this.standby.fail('bridge');
    this.storageFile.fail('bridge');
    this.cancelReplay();
    this.change('error');
    this.clear();
    void this.terminate();
  }

  /** Stop only our child, with at most one force attempt. A timeout does not imply exit. */
  private terminate(): Promise<void> {
    if (this.termination) return this.termination;
    const child = this.child;
    if (!child) return this.closed;
    const signal = (name: NodeJS.Signals) => {
      if (
        this.child !== child ||
        child.exitCode !== null ||
        child.signalCode !== null
      )
        return;
      try {
        child.kill(name);
      } catch {
        /* Wait for the actual close event. */
      }
    };
    this.termination = new Promise((resolve) => {
      let final: ReturnType<typeof setTimeout> | undefined;
      const grace = setTimeout(() => {
        signal('SIGKILL');
        final = setTimeout(() => {
          if (this.child === child) this.change('error');
          resolve();
        }, 2000);
      }, 3000);
      void this.closed.then(() => {
        clearTimeout(grace);
        clearTimeout(final);
        resolve();
      });
      signal('SIGTERM');
    });
    return this.termination;
  }

  private waitFrame(): void {
    this.awaiting = true;
    this.deadline = setTimeout(() => this.fail(), 5000);
  }

  private storageMode(): boolean {
    return this.mode === 'storage' || this.mode === 'storageExercise';
  }
  private protocolMatches(): boolean {
    if (this.mode === 'standby') return this.reader.diagnostics === undefined;
    const snapshot = this.reader.diagnostics;
    return (
      (this.mode === 'energy') === Boolean(snapshot?.energy) &&
      this.storageMode() === Boolean(snapshot?.storage) &&
      (this.mode === 'capabilities') === Boolean(snapshot?.capabilities) &&
      (this.mode === 'performance') === Boolean(snapshot?.performance)
    );
  }

  private receive(data: Buffer): void {
    if (this.current === 'stopping' || this.current === 'error') return;
    if (!this.awaiting) {
      this.fail();
      return;
    }
    try {
      const frame = this.reader.push(data);
      if (frame === undefined) return;
      const receivedAt = this.mode === 'performance' ? performance.now() : 0;
      if (!this.protocolMatches()) {
        this.fail();
        return;
      }
      clearTimeout(this.deadline);
      this.awaiting = false;
      if (this.current === 'starting') this.change('running');
      this.observeReplay();
      this.standby.acknowledge(frame);
      this.storageFile.acknowledge(frame, this.reader.diagnostics);
      if (this.reader.diagnostics) this.frame(frame, this.reader.diagnostics);
      else this.frame(frame);
      this.advanceBenchmark(receivedAt);
      this.drain();
    } catch {
      this.fail();
    }
  }

  private advanceBenchmark(receivedAt: number): void {
    if (this.mode !== 'performance' || this.benchmark.done) return;
    const snapshot = this.reader.diagnostics;
    if (!snapshot?.performance || snapshot.bootStep) return;
    if (this.requestStarted !== undefined) {
      this.benchmark.observe(
        snapshot.performance,
        this.requestStarted,
        receivedAt,
      );
      if (this.benchmark.done) this.results(this.benchmark.result());
    }
    const key = this.benchmark.nextKey();
    if (key !== undefined && this.visible) {
      this.requestStarted = performance.now();
      this.request(key);
    }
  }

  private request(code: number): void {
    if (!this.child || this.awaiting) return;
    this.waitFrame();
    this.child.stdin.write(Buffer.from([code]));
  }

  private drain(): void {
    if (!this.visible || this.awaiting || this.current !== 'running') return;
    const next = this.queue.shift();
    if (next !== undefined) this.request(next);
  }
}
