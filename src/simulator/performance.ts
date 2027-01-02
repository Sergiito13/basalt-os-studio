import { createHash } from 'node:crypto';

import { readLocalBytes } from '../setup/artifact';
export const performanceBytes = 12;
const unavailable = 0xffffffff;
export const totalRequests = 24;
const warmup = 4;
export const workload = 'menu-up-down-v1';
export interface PerformanceSnapshot {
  readonly renderUs: number;
  readonly dispatchUs: number;
  readonly peakKiB: number | null;
}
export function decodePerformance(bytes: Buffer): PerformanceSnapshot {
  if (bytes.length !== performanceBytes) throw new Error('Invalid performance');
  const renderUs = bytes.readUInt32LE(0);
  const dispatchUs = bytes.readUInt32LE(4);
  const peak = bytes.readUInt32LE(8);
  if (renderUs === unavailable || dispatchUs === unavailable)
    throw new Error('Invalid timing');
  return { renderUs, dispatchUs, peakKiB: peak === unavailable ? null : peak };
}
interface Distribution {
  readonly p50: number;
  readonly p95: number;
  readonly max: number;
}
function distribution(values: number[]): Distribution {
  const sorted = [...values].sort((a, b) => a - b);
  const rank = (p: number) => sorted[Math.ceil(sorted.length * p) - 1] ?? 0;
  return { p50: rank(0.5), p95: rank(0.95), max: rank(1) };
}
interface Sample {
  readonly native: PerformanceSnapshot;
  readonly started: number;
  readonly ended: number;
}
export interface PerformanceResult {
  readonly workload: typeof workload;
  readonly samples: number;
  readonly keyboardMs: Distribution;
  readonly nativeRenderMs: Distribution;
  readonly nativeDispatchMs: Distribution;
  readonly responsesPerSecond: number;
  readonly peakKiB: number | null;
}
export class PerformanceRun {
  private sent = 0;
  private readonly samples: Sample[] = [];
  private cancelled = false;

  get progress(): number {
    return this.sent;
  }
  get done(): boolean {
    return this.cancelled || this.sent === totalRequests;
  }
  cancel(): void {
    this.cancelled = true;
  }
  nextKey(): number | undefined {
    if (this.done) return undefined;
    // Alternating native menu navigation, no files, settings or input text.
    return this.sent % 2 === 0 ? 131 : 130;
  }
  observe(native: PerformanceSnapshot, started: number, ended: number): void {
    if (this.done) return;
    if (
      !Number.isFinite(started) ||
      !Number.isFinite(ended) ||
      ended <= started
    ) {
      this.cancel();
      return;
    }
    this.sent++;
    if (this.sent > warmup) this.samples.push({ native, started, ended });
  }
  result(): PerformanceResult | undefined {
    if (this.cancelled || this.sent !== totalRequests) return undefined;
    const first = this.samples[0];
    const last = this.samples.at(-1);
    if (!first || !last) return undefined;
    const samples = this.samples;
    const knownPeaks = samples.flatMap(({ native }) =>
      native.peakKiB == null ? [] : [native.peakKiB],
    );
    return {
      workload,
      samples: samples.length,
      keyboardMs: distribution(
        samples.map(({ started, ended }) => ended - started),
      ),
      nativeRenderMs: distribution(
        samples.map(({ native }) => native.renderUs / 1000),
      ),
      nativeDispatchMs: distribution(
        samples.map(({ native }) => native.dispatchUs / 1000),
      ),
      responsesPerSecond:
        (samples.length * 1000) / (last.ended - first.started),
      peakKiB: knownPeaks.length ? Math.max(...knownPeaks) : null,
    };
  }
}

/** Read a bounded regular executable, verifying the opened file before and after the read. */
export async function buildFingerprint(executable: string): Promise<string> {
  const bytes = await readLocalBytes(executable, 64 * 1024 * 1024);
  if (!bytes) throw new Error('Bridge executable unavailable');
  return createHash('sha256').update(bytes).digest('hex');
}
export interface PerformanceReport {
  readonly build: string;
  readonly result: PerformanceResult;
}
export class PerformanceComparison {
  latest: PerformanceReport | undefined;
  previous: PerformanceReport | undefined;
  observe(build: string, result: PerformanceResult): void {
    this.previous = this.latest;
    this.latest = { build, result };
  }
}
