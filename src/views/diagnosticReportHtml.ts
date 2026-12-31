import {
  type DiagnosticReport,
  evidenceLabels,
} from '../core/diagnosticReport';
import { escapeHtml as escape } from './htmlEscape';

export function diagnosticReportHtml(
  nonce: string,
  report: DiagnosticReport,
): string {
  const cards = report.sections
    .map(
      (section) =>
        `<article><h2>${escape(evidenceLabels[section.id])}</h2><ul>${section.lines.map((line) => `<li>${escape(line)}</li>`).join('')}</ul></article>`,
    )
    .join('');
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${escape(nonce)}'; style-src 'unsafe-inline'"><title>Diagnostic report</title><style>
 body{margin:0 auto;padding:24px;max-width:1180px;background:var(--vscode-editor-background);color:var(--vscode-foreground);font-family:var(--vscode-font-family)}h1{font-size:24px;margin-bottom:8px}h2{font-size:16px;margin-top:0}p,li{line-height:1.55;overflow-wrap:anywhere}.muted{color:var(--vscode-descriptionForeground)}.hero{border-left:4px solid var(--vscode-editorWarning-foreground);padding:12px 16px;background:var(--vscode-textBlockQuote-background);margin:16px 0}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:12px}article{padding:16px;border:1px solid var(--vscode-panel-border);border-radius:5px;background:var(--vscode-sideBar-background);min-width:0}ul{padding-left:18px}li{margin:6px 0}button{background:var(--vscode-button-background);color:var(--vscode-button-foreground);font:inherit;padding:8px 14px;border:0;border-radius:3px;cursor:pointer;margin:8px 0 16px}button:hover{background:var(--vscode-button-hoverBackground)}button:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}
 </style></head><body><h1>Diagnostic report</h1><p class="muted">BasaltOS Studio | Local evidence snapshot | ${escape(report.generatedAt)} UTC | Profile: ${escape(report.profile)}</p><div class="hero"><strong>No global pass/fail or hardware certification.</strong><p>Sources are independent, with no automatic relation between an archive hash, a build, simulator and the physical board. Unavailable evidence stays N/D.</p></div><button id="export" type="button">Export local report (.txt)</button>${report.omitted.length ? `<p class="muted">Not selected: ${escape(report.omitted.map((key) => evidenceLabels[key]).join(', '))}</p>` : ''}<section class="grid" aria-label="Selected evidence">${cards}</section><p class="muted">No private project paths or names, raw serial, PIN, credentials or telemetry. This snapshot does not query any device; close and reopen to collect again.</p><script nonce="${escape(nonce)}">const api=acquireVsCodeApi();document.getElementById('export').addEventListener('click',()=>api.postMessage({type:'export'}));</script></body></html>`;
}
