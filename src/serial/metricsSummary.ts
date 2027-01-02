import type { MetricPoint, MetricsSnapshot } from './metrics';
export function valueText(value: number | null | undefined, unit: string) {
  return value == null ? 'N/D' : String(value) + unit;
}
export function currentMetric(snapshot: MetricsSnapshot) {
  return snapshot.state === 'live' ? snapshot.samples.at(-1) : undefined;
}
export function chipC(point?: MetricPoint) {
  return point?.tempDeciC == null ? null : point.tempDeciC / 10;
}
export function taskCoverage(point?: MetricPoint) {
  return point
    ? point.tasksComplete
      ? 'complete reported list'
      : 'partial reported list; others N/D'
    : 'N/D';
}
export function qualityLine(s: MetricsSnapshot) {
  return (
    'Observed clock regressions: ' +
    s.resets +
    ' | gaps: ' +
    s.gaps +
    ' | invalid: ' +
    s.invalid +
    ' | oversized: ' +
    s.oversized +
    ' | evicted: ' +
    s.evicted +
    ' | duplicates: ' +
    s.duplicates
  );
}
function readings(point?: MetricPoint): string[] {
  return [
    'Heap: ' +
      valueText(point?.heap, ' B') +
      ' | minimum: ' +
      valueText(point?.heapMin, ' B'),
    'Temperature: ' +
      valueText(chipC(point), ' °C') +
      ' | battery: ' +
      valueText(point?.batteryMv, ' mV'),
    'Wi-Fi: ' + (point?.wifi ?? 'N/D') + ' | BLE: ' + (point?.ble ?? 'N/D'),
  ];
}
export function metricLines(snapshot: MetricsSnapshot): string[] {
  const p = currentMetric(snapshot);
  return [
    'State: ' +
      snapshot.state +
      ' | retained samples: ' +
      snapshot.samples.length,
    ...readings(p),
    qualityLine(snapshot),
    ...(p?.tasks.map(
      (t) => 'Stack free high-water mark: ' + t[1] + ' ' + t[2] + ' B',
    ) ?? []),
    'Task coverage: ' + taskCoverage(p),
  ];
}
