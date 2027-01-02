import { recordOf } from '../core/buildTypes';

export const metricsLimit = 1024;
export const historyLimit = 300;
export const cadenceMs = 2000;
const staleMs = 3 * cadenceMs;
const prefix = Buffer.from('BSM1 ', 'ascii');
const radio = [
  'idle',
  'busy',
  'scanning',
  'connected',
  'fault',
  'unavailable',
] as const;
const resets = [
  'power_on',
  'software',
  'task_wdt',
  'int_wdt',
  'watchdog',
  'panic',
  'brownout',
  'other',
] as const;
const names = [
  'app_main',
  'idle0',
  'idle1',
  'wifi_survey',
  'wifi_link',
  'ble_survey',
] as const;
type Radio = (typeof radio)[number];
type Reset = (typeof resets)[number];
type TaskName = (typeof names)[number] | `task-${number}`;
type Task = [number, TaskName, number];
export type Metric = {
  ms: number;
  heap: number;
  heapMin: number;
  tempDeciC: number | null;
  batteryMv: number | null;
  wifi: Radio;
  ble: Radio;
  tasks: Task[];
  tasksComplete: boolean;
  reset: Reset;
};
const keys = [
  'ms',
  'heap',
  'heapMin',
  'tempDeciC',
  'batteryMv',
  'wifi',
  'ble',
  'tasks',
  'tasksComplete',
  'reset',
];
function integer(value: unknown, low: number, high: number): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= low &&
    value <= high
  );
}
function u32(value: unknown): value is number {
  return integer(value, 0, 0xffffffff);
}
function validEnum<T extends string>(
  value: unknown,
  values: readonly T[],
): value is T {
  return values.some((item) => item === value);
}
function sensor(
  value: unknown,
  low: number,
  high: number,
): value is number | null {
  return value === null || integer(value, low, high);
}
function validName(value: unknown, id: number): value is TaskName {
  return validEnum(value, names) || value === 'task-' + id;
}
function validTask(value: unknown): value is Task {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    integer(value[0], 1, 0xffffffff) &&
    validName(value[1], value[0]) &&
    u32(value[2])
  );
}
function taskRows(value: unknown): Task[] | undefined {
  if (!Array.isArray(value) || value.length > 8 || !value.every(validTask))
    return;
  if (
    new Set(value.map((task) => task[0])).size !== value.length ||
    new Set(value.map((task) => task[1])).size !== value.length
  )
    return;
  return value.map((task) => [...task]);
}
function counters(row: Record<string, unknown>) {
  if (
    !integer(row.ms, 0, Number.MAX_SAFE_INTEGER) ||
    !u32(row.heap) ||
    !u32(row.heapMin) ||
    row.heapMin > row.heap
  )
    return;
  return { ms: row.ms, heap: row.heap, heapMin: row.heapMin };
}
function telemetry(row: Record<string, unknown>) {
  if (
    !sensor(row.tempDeciC, -400, 1250) ||
    !sensor(row.batteryMv, 1, 10000) ||
    !validEnum(row.wifi, radio) ||
    !validEnum(row.ble, radio) ||
    !validEnum(row.reset, resets) ||
    typeof row.tasksComplete !== 'boolean'
  )
    return;
  return {
    tempDeciC: row.tempDeciC,
    batteryMv: row.batteryMv,
    wifi: row.wifi,
    ble: row.ble,
    reset: row.reset,
    tasksComplete: row.tasksComplete,
  };
}
function objectOf(text: string): Record<string, unknown> | undefined {
  if (
    text.includes('\\') ||
    text.match(/"[A-Za-z]+"\s*:/g)?.length !== keys.length
  )
    return;
  const row = recordOf(JSON.parse(text));
  if (
    !row ||
    Object.keys(row).length !== keys.length ||
    !keys.every((key) => Object.hasOwn(row, key))
  )
    return;
  return row;
}
function parseRow(row: Record<string, unknown>): Metric | undefined {
  const count = counters(row),
    sensors = telemetry(row),
    tasks = taskRows(row.tasks);
  return count &&
    sensors &&
    tasks &&
    (!sensors.tasksComplete || tasks.length > 0)
    ? { ...count, ...sensors, tasks }
    : undefined;
}
/** Strict ASCII wire format. No raw fields or arbitrary task names retained. */
export function parseMetrics(line: Buffer): Metric | undefined {
  if (
    line.length > metricsLimit ||
    !line.subarray(0, prefix.length).equals(prefix) ||
    line.at(-1) !== 10
  )
    return;
  const body = line.subarray(prefix.length, -1);
  if (!body.every((byte) => byte >= 32 && byte <= 126)) return;
  try {
    const row = objectOf(body.toString('ascii'));
    if (!row) return;
    return parseRow(row);
  } catch {
    return;
  }
}
type ErrorKind = 'invalid' | 'oversized';
/** A single bounded buffer. Ignore unrelated serial lines before allocating/decoding. */
export class MetricsStream {
  private readonly bytes = Buffer.alloc(metricsLimit);
  private used = 0;
  private ignored = false;
  constructor(
    private readonly sample: (value: Metric) => void,
    private readonly bad: (kind: ErrorKind) => void,
  ) {}
  reset() {
    this.used = 0;
    this.ignored = false;
  }
  private finish() {
    if (!this.ignored && this.used >= prefix.length) {
      this.bytes[this.used++] = 10;
      const row = parseMetrics(this.bytes.subarray(0, this.used));
      if (row) this.sample(row);
      else this.bad('invalid');
    }
    this.reset();
  }
  private byte(value: number) {
    if (value === 10) {
      this.finish();
      return;
    }
    if (this.ignored) return;
    if (this.used < prefix.length && value !== prefix[this.used]) {
      this.ignored = true;
      return;
    }
    if (this.used >= metricsLimit - 1) {
      this.ignored = true;
      this.bad('oversized');
      return;
    }
    this.bytes[this.used++] = value;
  }
  push(chunk: Buffer) {
    for (const value of chunk) this.byte(value);
  }
}
export type MetricPoint = Metric & { epoch: number; receivedMs: number };
export type MetricsEvidence = {
  snapshot: MetricsSnapshot;
  capturedAt: number;
  savedSha256?: string;
};
export type MetricsSnapshot = {
  state: 'waiting' | 'live' | 'stale' | 'disconnected';
  samples: MetricPoint[];
  gaps: number;
  resets: number;
  evicted: number;
  invalid: number;
  oversized: number;
  duplicates: number;
};
export class MetricsHistory {
  private points: MetricPoint[] = [];
  private epoch = 0;
  private gaps = 0;
  private evicted = 0;
  private invalid = 0;
  private oversized = 0;
  private duplicates = 0;
  private origin: number | undefined;
  start() {
    this.points = [];
    this.epoch = 0;
    this.gaps = 0;
    this.evicted = 0;
    this.invalid = 0;
    this.oversized = 0;
    this.duplicates = 0;
    this.origin = undefined;
  }
  error(kind: ErrorKind) {
    if (kind === 'invalid') this.invalid++;
    else this.oversized++;
  }
  accept(value: Metric, received: number) {
    this.origin ??= received;
    const previous = this.points.at(-1);
    if (previous) {
      if (value.ms === previous.ms) {
        this.duplicates++;
        return;
      }
      if (value.ms < previous.ms) this.epoch++;
      else if (value.ms - previous.ms > staleMs) this.gaps++;
    }
    this.points.push({
      ...value,
      tasks: value.tasks.map((task) => [...task]),
      epoch: this.epoch,
      receivedMs: received - this.origin,
    });
    if (this.points.length > historyLimit) {
      this.points.shift();
      this.evicted++;
    }
  }
  snapshot(now: number, connected: boolean): MetricsSnapshot {
    const previous = this.points.at(-1);
    const age =
      previous && this.origin !== undefined
        ? now - this.origin - previous.receivedMs
        : Infinity;
    return {
      state: !connected
        ? 'disconnected'
        : !previous
          ? 'waiting'
          : age > staleMs
            ? 'stale'
            : 'live',
      samples: this.points.map((point) => ({
        ...point,
        tasks: point.tasks.map((task) => [...task]),
      })),
      gaps: this.gaps,
      resets: this.epoch,
      evicted: this.evicted,
      invalid: this.invalid,
      oversized: this.oversized,
      duplicates: this.duplicates,
    };
  }
}
