import {
  type ReplayDirection,
  type ReplayPreset,
  replayPresetSteps,
  replaySteps,
  TestReplay,
} from './testReplay';

export const suiteLimit = 6;
export type SuiteRoute =
  | { kind: ReplayPreset }
  | { kind: 'draft' | 'saved'; steps: ReplayDirection[] };

export type SuiteStatus =
  'idle' | 'running' | 'completed' | 'cancelled' | 'failed';
type RowStatus =
  'queued' | 'running' | 'acknowledged' | 'cancelled' | 'failed' | 'skipped';
type Failure = 'diagnostics' | 'bridge';
interface SuiteRow {
  kind: SuiteRoute['kind'];
  status: RowStatus;
  completed: number;
  total: number;
}

function customSuiteRoute(
  entry: object,
  kind: 'draft' | 'saved',
): SuiteRoute | undefined {
  if (
    Object.keys(entry).length !== 2 ||
    !('steps' in entry) ||
    !Object.hasOwn(entry, 'steps')
  )
    return undefined;
  const steps = replaySteps(entry.steps);
  return steps ? { kind, steps } : undefined;
}

function suiteRoute(entry: unknown): SuiteRoute | undefined {
  if (
    !entry ||
    typeof entry !== 'object' ||
    !('kind' in entry) ||
    !Object.hasOwn(entry, 'kind')
  )
    return undefined;
  if (entry.kind === 'vertical' || entry.kind === 'horizontal')
    return Object.keys(entry).length === 1 ? { kind: entry.kind } : undefined;
  if (entry.kind === 'draft' || entry.kind === 'saved')
    return customSuiteRoute(entry, entry.kind);
  return undefined;
}

export function suiteRoutes(value: unknown): SuiteRoute[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > suiteLimit)
    return undefined;
  const entries: readonly unknown[] = value;
  const result: SuiteRoute[] = [];
  for (const entry of entries) {
    const route = suiteRoute(entry);
    if (!route) return undefined;
    result.push(route);
  }
  return result;
}

function routeSteps(route: SuiteRoute): readonly number[] {
  return 'steps' in route ? route.steps : replayPresetSteps(route.kind);
}

/** A volatile batch of direction-only routes. One TestReplay owns each current row. */
export class RegressionSuite {
  private routes: SuiteRoute[] = [];
  private rows: SuiteRow[] = [];
  private current = new TestReplay();
  private index = 0;
  private status: SuiteStatus = 'idle';
  private reason: Failure | undefined;

  get active(): boolean {
    return this.status === 'running';
  }

  get snapshot() {
    return {
      status: this.status,
      rows: this.rows.map((row) => ({ ...row })),
      ...(this.reason ? { reason: this.reason } : {}),
    };
  }

  start(value: unknown): boolean {
    const routes = suiteRoutes(value);
    if (this.active || !routes) return false;
    this.routes = routes;
    this.rows = routes.map((route) => ({
      kind: route.kind,
      status: 'queued',
      completed: 0,
      total: routeSteps(route).length,
    }));
    this.index = 0;
    this.reason = undefined;
    this.status = 'running';
    this.beginRow();
    return true;
  }

  private beginRow(): void {
    const route = this.routes[this.index];
    const row = this.rows[this.index];
    if (!route || !row) return;
    this.current.startCustom(routeSteps(route));
    row.status = 'running';
  }

  next(): number | undefined {
    return this.active ? this.current.next() : undefined;
  }

  acknowledge(): void {
    if (!this.active) return;
    const row = this.rows[this.index];
    if (!row) return;
    this.current.acknowledge();
    row.completed = this.current.snapshot.completed;
    if (this.current.snapshot.status !== 'completed') return;
    row.status = 'acknowledged';
    this.index++;
    if (this.index === this.rows.length) this.status = 'completed';
    else this.beginRow();
  }

  private finish(status: 'cancelled' | 'failed', reason?: Failure): void {
    if (!this.active) return;
    this.current.cancel();
    this.reason = reason;
    this.status = status;
    this.rows.forEach((row, index) => {
      if (index === this.index) row.status = status;
      else if (index > this.index) row.status = 'skipped';
    });
  }

  cancel(): void {
    this.finish('cancelled');
  }
  fail(reason: Failure): void {
    this.finish('failed', reason);
  }
}
