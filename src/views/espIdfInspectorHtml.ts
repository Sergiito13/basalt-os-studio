import type { HistoryEntry } from '../build/firmwareHistory';
import {
  type ConfigValues,
  type FirmwareProfile,
  firmwareProfiles,
} from '../core/buildTypes';
import {
  configKeys,
  differingKeys,
  validateConfig,
} from '../core/espIdfConfig';
import type { EspIdfEvidence } from '../workspace/espIdfSources';
import { escapeHtml } from './htmlEscape';

export type ConfigHistory = Partial<Record<FirmwareProfile, HistoryEntry>>;
const nd = 'N/D';
const value = (v: ConfigValues | undefined, key: string) =>
  v?.[key] === undefined ? nd : escapeHtml(v[key] ?? nd);

function warningList(
  values: ConfigValues | undefined,
  source = 'Observed',
): string {
  const warnings = values ? validateConfig(values) : [];
  return warnings.length
    ? '<p class="warn">' +
        escapeHtml(source) +
        ' warnings</p><ul>' +
        warnings
          .map((warning) => '<li>' + escapeHtml(warning) + '</li>')
          .join('') +
        '</ul>'
    : '';
}

export function espIdfInspectorHtml(
  evidence: EspIdfEvidence,
  history: ConfigHistory,
): string {
  const rows = configKeys
    .map((key) => {
      const cells = firmwareProfiles
        .map((profile) => {
          const declared = evidence.profiles[profile];
          const captured = history[profile]?.config;
          const changed =
            declared?.[key] !== undefined &&
            captured?.[key] !== undefined &&
            declared[key] !== captured[key];
          return (
            '<td><strong>' +
            value(declared, key) +
            '</strong><small class="' +
            (changed ? 'warn' : '') +
            '">Build: ' +
            value(captured, key) +
            (changed ? ' · differs' : '') +
            '</small></td>'
          );
        })
        .join('');
      return (
        '<tr><th scope="row"><code>' +
        key.replace('CONFIG_', '') +
        '</code></th><td>' +
        value(evidence.defaults, key) +
        '</td>' +
        cells +
        '<td>' +
        value(evidence.generated, key) +
        '</td></tr>'
      );
    })
    .join('');
  const cards = firmwareProfiles
    .map((profile) => {
      const build = history[profile];
      const declared = evidence.profiles[profile],
        observed = build?.config;
      const changes = differingKeys(declared, observed);
      return (
        '<article><h3>' +
        profile +
        '</h3><p>Last successful build evidence: ' +
        (build?.config ? new Date(build.time).toISOString() : nd) +
        '</p><p>Observed reviewed options: ' +
        (observed ? Object.keys(observed).length : nd) +
        '</p><p>Known declared/build differences: ' +
        (declared && observed ? changes.length : nd) +
        '</p>' +
        warningList(declared, 'Declared') +
        warningList(observed, 'Build') +
        '</article>'
      );
    })
    .join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>ESP-IDF configuration inspector</title><style>
  body{padding:1.6rem;line-height:1.55;color:var(--vscode-editor-foreground);background:var(--vscode-editor-background);font-family:var(--vscode-font-family)}
  h1{font-size:1.75rem;margin:.5rem 0} .tag{font-size:.78rem;letter-spacing:.1em;color:var(--vscode-textLink-foreground)}
  p{margin:.5rem 0}.note{border-left:3px solid var(--vscode-focusBorder);padding:.6rem 1rem;background:var(--vscode-textBlockQuote-background)}
  .profiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:.8rem;margin:1.2rem 0}
  article{border:1px solid var(--vscode-panel-border);padding:.8rem 1rem;border-radius:.5rem}
  h3{margin:0;text-transform:capitalize}small{display:block;color:var(--vscode-descriptionForeground)}
  .table{overflow-x:auto;border:1px solid var(--vscode-panel-border);border-radius:.5rem;margin-top:1rem}
  table{border-collapse:collapse;width:100%;font-size:.9em} th,td{border-bottom:1px solid var(--vscode-panel-border);padding:.55rem .8rem;text-align:left;vertical-align:top}
  thead th{background:var(--vscode-sideBar-background)}code{font-size:.88em;overflow-wrap:anywhere}
  .warn,li{color:var(--vscode-editorWarning-foreground)} .footer{color:var(--vscode-descriptionForeground);font-size:.9em}
  </style></head><body><span class="tag">FIRMWARE / ADV · READ-ONLY</span><h1>ESP-IDF configuration inspector</h1>
  <div class="note"><strong>Declared ≠ generated ≠ installed firmware.</strong><p>Declared SDK: ${evidence.sdk ? escapeHtml(evidence.sdk.version + ' (' + evidence.sdk.source + ')') : nd}. Immutable image: ${evidence.sdk ? escapeHtml('espressif/idf@' + evidence.sdk.indexDigest) : nd}. Actual compiled SDK version: N/D (configuration evidence has no historical SDK association). Open setup to inspect a local cached image.</p><p>Common declarations: ${evidence.defaults ? 'sdkconfig.defaults read' : nd}. Profile projection: ${Object.keys(evidence.profiles).length ? 'recognized variant.defaults workflow' : nd}. Local sdkconfig (unassociated): ${evidence.generated ? 'read' : nd}. This is a fixed snapshot; reopen to refresh.</p></div>
  <div class="profiles">${cards}</div><h2>Reviewed configuration options</h2><p>Bold values are declared projections. Build values come from the last successful Studio run for that profile, not from the source defaults.</p>
  <div class="table"><table><thead><tr><th>CONFIG_ option</th><th>Declared common</th>${firmwareProfiles.map((profile) => '<th>' + profile + '</th>').join('')}<th>Local sdkconfig (unassociated)</th></tr></thead><tbody>${rows}</tbody></table></div>
  <h2>Local configuration warnings</h2>${warningList(evidence.generated) || '<p>No evidenced violation in reviewed options (not a validation result).</p>'}
  <p class="footer">N/D means unavailable, absent, malformed or unsupported evidence; no value is inferred. Only the fixed allowlist is inspected. No Kconfig evaluation, file edits, network, Docker, flash or device operation is performed. A historical generated config is not proof of the current checkout or physical device state.</p></body></html>`;
}
