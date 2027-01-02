import type { DiagnosticSnapshot } from './diagnostics';
import type { StorageSnapshot } from './storage';

// Fixed synthetic path and payload; neither user text nor host paths reach the bridge.
const path = '/sd/lab.txt';
const payload = 'LAB-OK';
const ascii = (text: string) => Array.from(text, (c) => c.charCodeAt(0));
const command = (text: string) => [...ascii(text), 13];
const monitor = () => [...command('monitor'), 131, 133];
const read = () => command(`cat ${path}`);
const edit = () => command(`edit ${path}`);
const stages = [
  { id: 'baseline', keys: [13, ...monitor()] },
  { id: 'empty', keys: [27, 27, ...command(`touch ${path}`), ...read()] },
  {
    id: 'savedRead',
    keys: [...edit(), ...ascii(payload), 133, 13, 27, ...read()],
  },
  { id: 'savedSpace', keys: monitor() },
  { id: 'writeFault', keys: [27, 27, ...edit(), 129, 88, 155] },
  { id: 'failedSave', keys: [133, 13] },
  { id: 'preserved', keys: [156, 27, 27, ...read()] },
  { id: 'readFault', keys: [153, ...read()] },
  { id: 'readRecovered', keys: [154, ...read()] },
  { id: 'finalSpace', keys: monitor() },
] as const;
type Stage = (typeof stages)[number]['id'];
type Status = 'idle' | 'running' | 'passed' | 'failed' | 'cancelled';
type Failure = Stage | 'bridge';
const total = stages.reduce((sum, stage) => sum + stage.keys.length, 0);
const frameLength = 240 * 135 * 2;

// Compare only the actual terminal output raster (exclude the status header,
// blinking input cursor and footer). This is not OCR or file-content parsing.
function outputRegion(frame: string): Buffer | undefined {
  const pixels = Buffer.from(frame, 'base64');
  return pixels.length === frameLength
    ? pixels.subarray(16 * 480, 96 * 480)
    : undefined;
}
function healthy(card: StorageSnapshot): boolean {
  return !card.readFault && !card.metadataFault && !card.cleanupFault;
}
function used(card: StorageSnapshot): number | undefined {
  return card.active &&
    card.allowed &&
    !card.confirming &&
    card.result === 0 &&
    card.managerState === 1 &&
    card.total === 8 * 1024 ** 3 &&
    card.free !== null
    ? card.total - card.free
    : undefined;
}

/** A fresh BSF5 process alone can run this fixed, bounded RAM-card exercise.
 * Checkpoints use matching native ACK frames and storage-manager metadata. */
export class StorageFileRun {
  private status: Status = 'idle';
  private failure: Failure | undefined;
  private acknowledged = 0;
  private stage = 0;
  private offset = 0;
  private ready = false;
  private pending = false;
  private baseline: number | undefined;
  private usedDelta: number | null = null;
  private empty: Buffer | undefined;
  private saved: Buffer | undefined;
  private observations: { id: Stage; ack: number }[] = [];

  get active(): boolean {
    return this.status === 'running';
  }
  get snapshot() {
    return {
      status: this.status,
      failure: this.failure,
      acknowledged: this.acknowledged,
      total,
      observations: this.observations.slice(),
      usedDelta: this.usedDelta,
      stage: stages[this.stage]?.id,
    };
  }
  start(): void {
    this.status = 'running';
    this.failure = undefined;
    this.acknowledged = 0;
    this.stage = this.offset = 0;
    this.ready = this.pending = false;
    this.baseline = this.empty = this.saved = undefined;
    this.usedDelta = null;
    this.observations = [];
  }
  next(): number | undefined {
    if (!this.active || !this.ready || this.pending) return undefined;
    const code = stages[this.stage]?.keys[this.offset];
    if (code !== undefined) this.pending = true;
    return code;
  }
  acknowledge(frame: string, snapshot?: DiagnosticSnapshot): void {
    if (!this.active) return;
    const card = snapshot?.storage;
    if (!card || card.state !== 1 || !card.present) {
      this.fail('bridge');
      return;
    }
    if (!this.ready) {
      this.observeBoot(snapshot.bootStep, card);
      return;
    }
    if (!this.pending) return;
    if (snapshot.bootStep !== 0) {
      this.fail('bridge');
      return;
    }
    this.acceptAck(card, frame);
  }
  private observeBoot(bootStep: number, card: StorageSnapshot): void {
    if (bootStep !== 0) return;
    if (!healthy(card) || card.active) this.fail('bridge');
    else this.ready = true;
  }
  private acceptAck(card: StorageSnapshot, frame: string): void {
    const stage = stages[this.stage];
    if (!stage) {
      this.fail('bridge');
      return;
    }
    this.pending = false;
    this.acknowledged++;
    if (++this.offset < stage.keys.length) return;
    if (!this.observe(stage.id, card, frame)) {
      this.fail(stage.id);
      return;
    }
    this.observations.push({ id: stage.id, ack: this.acknowledged });
    this.offset = 0;
    if (++this.stage === stages.length) this.finish('passed');
  }
  private space(
    stage: 'baseline' | 'savedSpace' | 'finalSpace',
    card: StorageSnapshot,
  ): boolean {
    const bytes = healthy(card) ? used(card) : undefined;
    if (bytes === undefined) return false;
    if (stage === 'baseline') {
      this.baseline = bytes;
      return true;
    }
    const delta = this.baseline === undefined ? null : bytes - this.baseline;
    if (delta !== payload.length) return false;
    this.usedDelta = delta;
    return true;
  }
  private observe(id: Stage, card: StorageSnapshot, frame: string): boolean {
    if (id === 'baseline' || id === 'savedSpace' || id === 'finalSpace')
      return this.space(id, card);
    if (id === 'writeFault' || id === 'failedSave')
      return (
        card.metadataFault &&
        !card.readFault &&
        !card.cleanupFault &&
        !card.active
      );
    return this.observeRead(id, card, frame);
  }
  private observeRead(
    id: Stage,
    card: StorageSnapshot,
    frame: string,
  ): boolean {
    const output = outputRegion(frame);
    if (!output || card.active) return false;
    if (id === 'readFault') return this.readFault(card, output);
    if (!healthy(card)) return false;
    if (id === 'empty') {
      this.empty = output;
      return true;
    }
    if (id === 'savedRead') return this.captureSaved(output);
    return !!this.saved && output.equals(this.saved);
  }
  private readFault(card: StorageSnapshot, output: Buffer): boolean {
    return (
      card.readFault &&
      !card.metadataFault &&
      !card.cleanupFault &&
      !!this.saved &&
      !output.equals(this.saved)
    );
  }
  private captureSaved(output: Buffer): boolean {
    if (!this.empty || output.equals(this.empty)) return false;
    this.saved = output;
    this.empty = undefined;
    return true;
  }
  private finish(status: Status, reason?: Failure): void {
    if (!this.active) return;
    this.status = status;
    this.failure = reason;
    this.pending = false;
    this.empty = this.saved = undefined;
  }
  cancel(): void {
    this.finish('cancelled');
  }
  fail(reason: Failure): void {
    this.finish('failed', reason);
  }
}
