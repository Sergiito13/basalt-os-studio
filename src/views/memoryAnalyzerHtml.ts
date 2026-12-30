import type { HistoryEntry } from '../build/firmwareHistory';
import type { FirmwareProfile, MemoryRegion } from '../core/buildTypes';
import { escapeHtml } from './htmlEscape';

const unavailable = 'Unavailable (N/D)';
function bytes(value: number | undefined): string {
  return value === undefined
    ? unavailable
    : value.toLocaleString('en-US') + ' B';
}
function bar(used: number, capacity: number): string {
  const ratio = (100 * used) / capacity;
  const percent = Math.max(0, Math.min(100, ratio));
  return (
    '<progress aria-label="Measured usage" max="100" value="' +
    percent.toFixed(2) +
    '"></progress><span>' +
    ratio.toFixed(2) +
    '%</span>'
  );
}
function flashCard(entry: HistoryEntry | undefined): string {
  const f = entry?.firmware;
  if (!f)
    return (
      '<section><h2>Factory app partition</h2><p>' +
      unavailable +
      '</p></section>'
    );
  const below = f.remaining < f.minimum;
  return (
    '<section><h2>Factory app partition · Flash</h2><div class="big">' +
    bytes(f.image) +
    '</div>' +
    '<p>Application BIN / actual generated partition: ' +
    bytes(f.capacity) +
    '</p>' +
    bar(f.image, f.capacity) +
    '<p>Free ' +
    bytes(f.remaining) +
    ' · minimum ' +
    bytes(f.minimum) +
    '</p><p class="' +
    (below ? 'warning' : 'good') +
    '">' +
    (below ? 'Below minimum reserve' : 'Meets minimum reserve') +
    ': margin ' +
    bytes(f.remaining - f.minimum) +
    '</p></section>'
  );
}
function diramCard(entry: HistoryEntry | undefined): string {
  const d = entry?.diram;
  if (!d)
    return '<section><h2>Linked DIRAM</h2><p>' + unavailable + '</p></section>';
  return (
    '<section><h2>Linked DIRAM · RAM</h2><div class="big">' +
    bytes(d.used) +
    '</div>' +
    '<p>Linker allocation / reported capacity: ' +
    bytes(d.capacity) +
    '</p>' +
    bar(d.used, d.capacity) +
    '<p>Linker remaining: ' +
    bytes(d.remaining) +
    ' (not runtime free heap)</p></section>'
  );
}
function sectionRows(region: MemoryRegion): string {
  if (!region.sections.length)
    return '<p>' + unavailable + ' · no section sizes</p>';
  return (
    '<table><tbody>' +
    region.sections
      .map(
        (s) =>
          '<tr><th scope="row">' +
          escapeHtml(s.name) +
          '</th><td>' +
          bytes(s.bytes) +
          '</td><td>' +
          (region.used ? bar(s.bytes, region.used) : unavailable) +
          '</td></tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}
function regionCard(region: MemoryRegion): string {
  const capacity =
    region.capacity === undefined
      ? '<p>Linker capacity: ' + unavailable + '</p>'
      : '<p>Reported capacity: ' +
        bytes(region.capacity) +
        '; remaining ' +
        bytes(region.remaining) +
        '</p>' +
        bar(region.used, region.capacity);
  return (
    '<section><h3>' +
    escapeHtml(region.name) +
    ' · ' +
    bytes(region.used) +
    '</h3>' +
    capacity +
    (region.remaining === 0
      ? '<p class="warning">No remaining reported linker capacity</p>'
      : '') +
    sectionRows(region) +
    '</section>'
  );
}
function historyUsage(
  used: number | undefined,
  limit: number | undefined,
): string {
  return used === undefined || !limit
    ? unavailable
    : bytes(used) + ' / ' + bytes(limit) + bar(used, limit);
}
function historyRow(entry: HistoryEntry): string {
  return (
    '<tr><td>' +
    escapeHtml(new Date(entry.time).toISOString()) +
    '</td><td>' +
    escapeHtml(entry.status) +
    '</td><td>' +
    historyUsage(entry.firmware?.image, entry.firmware?.capacity) +
    '</td><td>' +
    historyUsage(entry.diram?.used, entry.diram?.capacity) +
    '</td></tr>'
  );
}
export function memoryAnalyzerHtml(
  profile: FirmwareProfile,
  rows: readonly HistoryEntry[],
  running = false,
): string {
  const latest = rows[0];
  const state = running
    ? 'Build running. Latest completed record shown; no live estimates.'
    : 'Snapshot of recorded build evidence.';
  const summary = latest
    ? 'Latest record: ' +
      escapeHtml(latest.status) +
      ' · ' +
      new Date(latest.time).toISOString()
    : 'No recorded build for this profile.';
  const regionSummary = latest?.memory?.length
    ? '<div class="grid">' + latest.memory.map(regionCard).join('') + '</div>'
    : '<p>' +
      unavailable +
      ' · table not captured or invalid; run a new explicit ADV build to collect section sizes.</p>';
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Memory and partitions</title><style>
  body{font-family:var(--vscode-font-family);background:var(--vscode-editor-background);color:var(--vscode-foreground);max-width:1180px;margin:auto;padding:20px}
  h1{font-size:24px} h2{font-size:18px} h3{font-size:15px} .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(270px,1fr));gap:12px}
  section{padding:14px;border:1px solid var(--vscode-panel-border);border-radius:5px;background:var(--vscode-sideBar-background)}
  .big{font-size:24px;font-weight:600;color:var(--vscode-textLink-foreground)} .muted{color:var(--vscode-descriptionForeground)} .warning{font-weight:bold;color:var(--vscode-editorWarning-foreground)} .good{font-weight:bold;color:var(--vscode-testing-iconPassed)}
  progress{width:75%;height:13px;margin:3px 6px 3px 0;accent-color:var(--vscode-progressBar-background)} table{width:100%;border-collapse:collapse;table-layout:fixed} th,td{border-bottom:1px solid var(--vscode-panel-border);padding:8px;text-align:left;overflow-wrap:anywhere} p{line-height:1.55}
  </style></head><body><h1>Memory and partitions</h1><p class="muted">BasaltOS Studio · ADV ${escapeHtml(profile)} · ${state}</p><p>${summary}</p>
  <div class="grid">${flashCard(latest)}${diramCard(latest)}</div>
  <h2>Memory regions and section sizes</h2><p class="muted">ESP-IDF link-time Memory Type Usage Summary. Section bars show share of their own region; never add Flash and RAM or infer a partition from a BIN.</p>${regionSummary}
  <h2>Recent build history · same profile</h2><table><thead><tr><th>UTC</th><th>Status</th><th>Application / partition</th><th>Linked DIRAM / capacity</th></tr></thead><tbody>${rows.map(historyRow).join('')}</tbody></table>
  <p class="muted">Measurements come from explicit local ADV builds. This is not host RAM usage, physical memory, runtime heap or a complete flash layout. Rerun the command after a build finishes to refresh.</p></body></html>`;
}
