import type { FirmwareEntry } from '../build/firmwareArchive';
import type { FirmwareComparison } from '../build/firmwareComparison';
import { escapeHtml } from './htmlEscape';

const unavailable = 'Unavailable';
function size(value: number | undefined): string {
  return value === undefined
    ? unavailable
    : value.toLocaleString('en-US') + ' B';
}
function change(value: number | undefined): string {
  return value === undefined
    ? unavailable + ' (missing or different partition)'
    : (value > 0 ? '+' : '') + size(value);
}
function row(title: string, a: string, b: string): string {
  return (
    '<tr><th scope="row">' +
    escapeHtml(title) +
    '</th><td>' +
    escapeHtml(a) +
    '</td><td>' +
    escapeHtml(b) +
    '</td></tr>'
  );
}
function provenance(entry: FirmwareEntry): string {
  return entry.commit ? entry.commit + ' (' + entry.source + ')' : unavailable;
}
export function comparisonHtml(
  a: FirmwareEntry,
  b: FirmwareEntry,
  result: FirmwareComparison,
): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Firmware comparison</title><style>
  body{font-family:var(--vscode-font-family);color:var(--vscode-foreground);background:var(--vscode-editor-background);padding:24px;max-width:1180px;margin:auto}
  h1{font-size:24px} h2{font-size:16px} .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}
  .card{padding:16px;background:var(--vscode-sideBar-background);border:1px solid var(--vscode-panel-border);border-radius:5px}
  .value{font-size:20px;font-weight:600;overflow-wrap:anywhere;color:var(--vscode-textLink-foreground)}
  th,td{padding:10px;text-align:left;overflow-wrap:anywhere;border-bottom:1px solid var(--vscode-panel-border)} table{width:100%;table-layout:fixed;border-collapse:collapse}
  th{width:26%} p{line-height:1.55}.muted{color:var(--vscode-descriptionForeground)}
  </style></head><body><h1>Firmware comparison</h1><p class="muted">BasaltOS Studio · Local archived ADV application BIN · Verified at comparison time</p>
  <div class="cards"><section class="card"><h2>Size delta (B − A)</h2><div class="value">${escapeHtml(change(result.bytesDelta))}</div></section>
  <section class="card"><h2>Free partition delta</h2><div class="value">${escapeHtml(change(result.reserveDelta))}</div></section>
  <section class="card"><h2>SHA-256</h2><div class="value">${result.sameHash ? 'Matching hashes' : 'Different hashes'}</div></section></div>
  <table><thead><tr><th scope="col">Metric</th><th scope="col">A · baseline</th><th scope="col">B · comparison</th></tr></thead><tbody>
  ${row('Profile', a.profile, b.profile)}
  ${row('Version', a.version, b.version)}
  ${row('Build result', a.status, b.status)}
  ${row('Archived at (UTC)', new Date(a.time).toISOString(), new Date(b.time).toISOString())}
  ${row('Integrity', 'Verified', 'Verified')}
  ${row('Application size', size(a.bytes), size(b.bytes))}
  ${row('Partition capacity', size(a.firmware?.capacity), size(b.firmware?.capacity))}
  ${row('Free partition reserve', size(a.firmware?.remaining), size(b.firmware?.remaining))}
  ${row('Minimum required reserve', size(a.firmware?.minimum), size(b.firmware?.minimum))}
  ${row('SHA-256', a.sha256, b.sha256)}
  ${row('Source commit', provenance(a), provenance(b))}
  </tbody></table><p class="muted">Size is not identity. A matching SHA-256 indicates matching archived application bytes, not identical build configuration or a complete flash package. Historical records without captured partition metrics remain unavailable. No device operation performed.</p></body></html>`;
}
