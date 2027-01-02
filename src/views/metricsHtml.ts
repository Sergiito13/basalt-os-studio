import {
  type Metric,
  type MetricPoint,
  MetricsHistory,
  type MetricsSnapshot,
} from '../serial/metrics';
import {
  chipC,
  currentMetric,
  qualityLine,
  taskCoverage,
  valueText,
} from '../serial/metricsSummary';
import { escapeHtml as escape } from './htmlEscape';
export type MetricSource = 'live' | 'demo';
const base: Metric = {
  ms: 0,
  heap: 49200,
  heapMin: 46500,
  tempDeciC: 430,
  batteryMv: 4010,
  wifi: 'idle',
  ble: 'unavailable',
  tasks: [[1, 'app_main', 2048]],
  tasksComplete: false,
  reset: 'power_on',
};
export function demoMetrics(): MetricsSnapshot {
  const history = new MetricsHistory();
  history.start();
  for (let i = 0; i < 24; i++)
    history.accept(
      {
        ...base,
        ms: i * 2000,
        heap: 49200 + Math.round(Math.sin(i / 3) * 1300),
        tempDeciC: 430 + i,
        batteryMv: 4010 - i,
      },
      i * 2000,
    );
  return history.snapshot(46000, true);
}
type Getter = (p: MetricPoint) => number | null;
function pathLines(
  points: MetricPoint[],
  get: Getter,
  low: number,
  span: number,
): string[][] {
  const lines: string[][] = [];
  let current: string[] = [];
  for (const [i, p] of points.entries()) {
    const previous = points[i - 1];
    const n = get(p);
    if (
      n === null ||
      (previous && (p.epoch !== previous.epoch || p.ms - previous.ms > 6000))
    ) {
      if (current.length) lines.push(current);
      current = [];
    }
    if (n === null) continue;
    current.push(
      ((i * 300) / Math.max(1, points.length - 1)).toFixed(2) +
        ',' +
        (58 - ((n - low) * 50) / span).toFixed(2),
    );
  }
  if (current.length) lines.push(current);
  return lines;
}
function series(snapshot: MetricsSnapshot, get: Getter): string {
  const points = snapshot.samples;
  const values = points.map(get).filter((n): n is number => n !== null);
  if (!values.length) return '<p>N/D — no samples</p>';
  const low = Math.min(...values),
    high = Math.max(...values);
  return (
    '<svg viewBox="0 0 300 64" role="img" aria-label="Recent samples, gaps are not interpolated">' +
    pathLines(points, get, low, Math.max(1, high - low))
      .map((line) =>
        line.length === 1
          ? '<circle cx="' +
            line[0]!.split(',')[0] +
            '" cy="' +
            line[0]!.split(',')[1] +
            '" r="2"/>'
          : '<polyline points="' + line.join(' ') + '"/>',
      )
      .join('') +
    '</svg><small>Observed range: ' +
    low +
    ' – ' +
    high +
    '</small>'
  );
}
function chart(
  title: string,
  value: number | null | undefined,
  unit: string,
  snapshot: MetricsSnapshot,
  get: Getter,
) {
  return (
    '<section><h2>' +
    title +
    '</h2><strong>' +
    valueText(value, unit) +
    '</strong>' +
    series(snapshot, get) +
    '</section>'
  );
}
function radioTimeline(snapshot: MetricsSnapshot, key: 'wifi' | 'ble') {
  return (
    '<div class="timeline" aria-label="' +
    key +
    ' recent states">' +
    snapshot.samples
      .slice(-40)
      .map(
        (p) =>
          '<span class="radio-' +
          escape(p[key]) +
          '" title="' +
          escape(p[key]) +
          '"></span>',
      )
      .join('') +
    '</div>'
  );
}
function radioCard(snapshot: MetricsSnapshot, p?: MetricPoint) {
  return (
    '<section><h2>Wi-Fi / BLE</h2><p>' +
    escape(p?.wifi ?? 'N/D') +
    ' / ' +
    escape(p?.ble ?? 'N/D') +
    '</p><p>Reset reason: ' +
    escape(p?.reset ?? 'N/D') +
    '</p>Wi-Fi' +
    radioTimeline(snapshot, 'wifi') +
    'BLE' +
    radioTimeline(snapshot, 'ble') +
    '</section>'
  );
}
type TaskIdentity = { epoch: number; id: number; name: string };
function taskIdentities(snapshot: MetricsSnapshot): TaskIdentity[] {
  const identities = new Map<string, TaskIdentity>();
  for (const point of [...snapshot.samples].reverse()) {
    for (const [id, name] of point.tasks) {
      const key = point.epoch + ':' + id;
      if (!identities.has(key))
        identities.set(key, { epoch: point.epoch, id, name });
    }
    if (identities.size >= 8) break;
  }
  return [...identities.values()].slice(0, 8);
}
function stackValue(point: MetricPoint | undefined, identity: TaskIdentity) {
  return point?.epoch === identity.epoch
    ? (point.tasks.find((task) => task[0] === identity.id)?.[2] ?? null)
    : null;
}
function stackCard(snapshot: MetricsSnapshot, p?: MetricPoint) {
  const graphs = taskIdentities(snapshot)
    .map(
      (identity) =>
        '<p>' +
        escape(identity.name) +
        ' (epoch ' +
        identity.epoch +
        ', task ID ' +
        identity.id +
        '): ' +
        valueText(stackValue(p, identity), ' B') +
        '</p>' +
        series(snapshot, (point) => stackValue(point, identity)),
    )
    .join('');
  return (
    '<section><h2>Task stack high-water marks</h2><p>' +
    taskCoverage(p) +
    '</p>' +
    graphs +
    '</section>'
  );
}
function cards(snapshot: MetricsSnapshot) {
  const p = currentMetric(snapshot);
  return (
    chart('Internal heap', p?.heap, ' B', snapshot, (p) => p.heap) +
    chart('Minimum heap', p?.heapMin, ' B', snapshot, (p) => p.heapMin) +
    chart('Chip temperature', chipC(p), ' °C', snapshot, (p) => chipC(p)) +
    chart(
      'Battery voltage',
      p?.batteryMv,
      ' mV',
      snapshot,
      (p) => p.batteryMv,
    ) +
    radioCard(snapshot, p) +
    stackCard(snapshot, p)
  );
}
export function metricsHtml(
  snapshot: MetricsSnapshot,
  source: MetricSource,
): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';"><title>Cardputer ADV metrics</title><style>
 body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);max-width:980px;padding:24px;margin:auto} h1{font-size:1.75rem} h2{font-size:1rem;margin:0 0 12px}.hero{padding:14px;border-left:4px solid var(--vscode-editorWarning-foreground);background:var(--vscode-textBlockQuote-background)} .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px;margin:18px 0} section{border:1px solid var(--vscode-panel-border);border-radius:8px;padding:16px}strong{font-size:1.6rem}svg{display:block;width:100%;margin-top:8px;height:64px;color:var(--vscode-charts-green)}polyline{stroke:currentColor;fill:none;stroke-width:1.8}circle{fill:currentColor}p{line-height:1.5}.timeline{display:flex;height:9px;gap:2px;margin:6px 0 12px}.timeline span{flex:1;background:var(--vscode-descriptionForeground)}.radio-idle{opacity:.55}.radio-busy,.radio-scanning{background:var(--vscode-charts-yellow)!important}.radio-connected{background:var(--vscode-charts-green)!important}.radio-fault{background:var(--vscode-charts-red)!important}.radio-unavailable{opacity:.2}
 </style></head><body><h1>Cardputer ADV · Live metrics</h1><p class="hero">${source === 'demo' ? 'DEMO · synthetic samples; no device access by demo' : 'RECEIVE-ONLY · existing USB serial session; no commands sent'}<br>State: ${escape(snapshot.state)}. Diagnostics firmware emits only while available; silence is not proof of failure.</p><div class="grid">${cards(snapshot)}</div>
 <p>${escape(qualityLine(snapshot))} · Retained ${snapshot.samples.length}/300. Graphs show received samples only, separate epochs and gaps.</p><p>To save this structured session choose BasaltOS Studio: Export metrics session. Use Open live metrics or Open metrics demo to change view. No raw serial text, identifiers or credentials included.</p></body></html>`;
}
