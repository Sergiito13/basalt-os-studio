import type { SuiteStatus } from './regressionSuite';

const pixelCount = 240 * 135;
const bytes = pixelCount * 2;

export function isFrame(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length === 86400 &&
    /^[A-Za-z0-9+/]+$/.test(value)
  );
}

export function compareFrames(baseline: string, current: string) {
  if (!isFrame(baseline) || !isFrame(current))
    throw new Error('Invalid RGB565 frame');
  const a = Buffer.from(baseline, 'base64');
  const b = Buffer.from(current, 'base64');
  const diff = Buffer.alloc(bytes);
  let changed = 0;
  for (let i = 0; i < bytes; i += 2) {
    if (a.readUInt16LE(i) !== b.readUInt16LE(i)) {
      changed++;
      diff.writeUInt16LE(0xfc60, i);
    }
  }
  return { changed, diff: diff.toString('base64') };
}

/** Bounded, volatile snapshots, for an explicitly navigated RAM-only demo. */
export class VisualRegression {
  private project: string | undefined;
  private safe = false;
  baseline: string | undefined;
  current: string | undefined;
  result: ReturnType<typeof compareFrames> | undefined;
  get allowed(): boolean {
    return this.safe;
  }
  start(project: string): void {
    if (project !== this.project) this.clear();
    this.project = project;
    this.safe = true;
  }
  input(code: number): void {
    if (code >= 32 && code <= 126) this.safe = false;
  }
  capture(kind: 'baseline' | 'current', frame: unknown): boolean {
    if (!this.safe || !isFrame(frame)) return false;
    if (kind === 'current' && !this.baseline) return false;
    if (kind === 'baseline') {
      this.baseline = frame;
      this.current = undefined;
    } else {
      this.current = frame;
    }
    this.result =
      this.baseline && this.current
        ? compareFrames(this.baseline, this.current)
        : undefined;
    return true;
  }
  clearSnapshots(): void {
    this.baseline = this.current = this.result = undefined;
  }
  clear(): void {
    this.project = undefined;
    this.safe = false;
    this.clearSnapshots();
  }
}

type SuiteComparison =
  | { status: 'notRequested' | 'pending' | 'unavailable' }
  | { status: 'compared'; changed: number };

/** Explicit visual evidence of the final acknowledged frame, never a functional PASS. */
export class SuiteVisualComparison {
  private evidence: SuiteComparison = { status: 'notRequested' };
  private baseline: string | undefined;

  get snapshot(): SuiteComparison {
    return { ...this.evidence };
  }

  reset(): void {
    this.evidence = { status: 'notRequested' };
    this.baseline = undefined;
  }

  start(requested: boolean, visual: VisualRegression): void {
    this.reset();
    if (!requested) return;
    this.baseline = visual.allowed ? visual.baseline : undefined;
    this.evidence = { status: this.baseline ? 'pending' : 'unavailable' };
  }

  observe(
    status: SuiteStatus | undefined,
    visual: VisualRegression,
    frame?: string,
  ): boolean {
    if (this.evidence.status !== 'pending') return false;
    if (status === 'cancelled' || status === 'failed') {
      this.evidence = { status: 'unavailable' };
    } else if (status === 'completed' && frame !== undefined) {
      this.evidence =
        this.baseline === visual.baseline &&
        visual.capture('current', frame) &&
        visual.result
          ? { status: 'compared', changed: visual.result.changed }
          : { status: 'unavailable' };
    } else return false;
    this.baseline = undefined;
    return true;
  }
}
