import type { RecoveryPackage } from '../build/recoveryPackage';
import { escapeHtml } from './htmlEscape';

function rows(pkg: Extract<RecoveryPackage, { state: 'verified' }>): string {
  return pkg.manifest.files
    .map(
      (file) =>
        '<tr><th scope="row">' +
        escapeHtml(file.name) +
        '</th><td>0x' +
        file.address.toString(16).padStart(6, '0') +
        ' – 0x' +
        (file.address + file.bytes - 1).toString(16).padStart(6, '0') +
        '</td><td>' +
        file.bytes.toLocaleString('en-US') +
        '</td><td><code>' +
        escapeHtml(file.sha256) +
        '</code></td></tr>',
    )
    .join('');
}

function verified(
  pkg: Extract<RecoveryPackage, { state: 'verified' }>,
): string {
  const { manifest: m, provenance: p } = pkg;
  const fixture = p.version.startsWith('synthetic-')
    ? ' • SYNTHETIC TEST FIXTURE — NOT FLASHABLE'
    : '';
  return (
    '<p class="badge">3 / 3 artifacts • SHA-256 verified' +
    fixture +
    '</p><div class="summary"><section><small>Target / flash</small><strong>ESP32-S3 / 8 MiB</strong></section><section><small>Factory partition</small><strong>' +
    m.factoryCapacity.toLocaleString('en-US') +
    ' B</strong></section><section><small>Profile / version</small><strong>' +
    escapeHtml(p.profile) +
    ' / ' +
    escapeHtml(p.version) +
    '</strong></section></div><h2>Verified flash ranges (inclusive)</h2><table><thead><tr><th>Artifact</th><th>Address range</th><th>Bytes</th><th>SHA-256</th></tr></thead><tbody>' +
    rows(pkg) +
    '</tbody></table><h2>Build metadata</h2><p>Schema ' +
    m.schema +
    ' · ' +
    escapeHtml(m.flashMode) +
    ' · ' +
    escapeHtml(m.flashFreq) +
    ' · ' +
    new Date(p.time).toISOString() +
    '</p><p>Source: ' +
    escapeHtml(p.commit ?? 'N/D') +
    ' (' +
    escapeHtml(p.source) +
    ')</p><p>Use <b>Export verified recovery package</b> to create a new local directory. Hash checks establish byte integrity, not authenticity or device compatibility.</p>'
  );
}

export function recoveryHtml(pkg: RecoveryPackage): string {
  const detail =
    pkg.state === 'verified'
      ? verified(pkg)
      : '<p class="badge">' +
        (pkg.state === 'invalid'
          ? 'Integrity check failed'
          : 'Application BIN only / recovery metadata unavailable') +
        '</p><table><thead><tr><th>Artifact</th><th>Address</th><th>Verification</th></tr></thead><tbody>' +
        ['Bootloader', 'Partition table', 'Application']
          .map(
            (name) => '<tr><th>' + name + '</th><td>N/D</td><td>N/D</td></tr>',
          )
          .join('') +
        '</tbody></table><h2>Export blocked</h2><p>Run a new explicit ADV build that produces all required artifacts and valid flash metadata. Existing application archives are not complete recovery packages.</p>';
  return `<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Recovery packages</title><style>
  body {margin:32px auto;padding:0 24px;max-width:1100px;background:var(--vscode-editor-background);color:var(--vscode-foreground);font:var(--vscode-font-size) var(--vscode-font-family)}
  h1{font-size:26px;margin:0 0 8px}h2{font-size:17px;margin-top:24px}p{line-height:1.55}.muted{color:var(--vscode-descriptionForeground)}
  .badge{border:1px solid var(--vscode-panel-border);border-left:4px solid var(--vscode-textLink-foreground);padding:12px;background:var(--vscode-sideBar-background)}
  .summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px}.summary section{border:1px solid var(--vscode-panel-border);padding:18px;border-radius:4px;background:var(--vscode-sideBar-background)}
  small,strong{display:block}strong{font-size:17px;margin-top:8px;overflow-wrap:anywhere}table{width:100%;border-collapse:collapse;table-layout:fixed}td,th{padding:9px;text-align:left;border-bottom:1px solid var(--vscode-panel-border);overflow-wrap:anywhere}th:nth-child(4){width:36%}code{font-size:11px}
  </style></head><body><h1>Recovery packages</h1><p class="muted">BasaltOS Studio · Cardputer ADV · Local archive inspection</p>${detail}<h2>Recovery scope</h2><p>Bootloader, partition table and factory application only. NVS, PHY data, credentials, personal settings and flash readback are excluded. Export does not flash, erase or connect a device.</p></body></html>`;
}
