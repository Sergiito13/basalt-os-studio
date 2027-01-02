import {
  bindingEvidence,
  definitions,
  historicalEvidence,
  observations,
  type PhysicalRun,
  statusLabels,
} from '../physical/checklist';
import { escapeHtml as escape } from './htmlEscape';
import { physicalLabScript } from './physicalLabScript';

const css = `
body { max-width: 1000px; margin: 0 auto; padding: 28px; font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
h1 { margin: 0 0 6px; font-size: 1.8rem; } h2 { font-size: 1.1rem; margin: 0; }
p { line-height: 1.5; margin: 8px 0; overflow-wrap: anywhere; }
.hero { border-left: 4px solid var(--vscode-editorWarning-foreground); background: var(--vscode-textBlockQuote-background); padding: 12px 16px; margin: 16px 0; }
.toolbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 14px 0; }
button { cursor: pointer; border: 0; padding: 8px 14px; border-radius: 3px; background: var(--vscode-button-background); color: var(--vscode-button-foreground); font: inherit; }
button:hover { background: var(--vscode-button-hoverBackground); } button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
button:focus-visible, select:focus-visible { outline: 2px solid var(--vscode-focusBorder); outline-offset: 2px; }
.grid { display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,360px),1fr)); gap: 12px; }
.card { border: 1px solid var(--vscode-panel-border); border-radius: 6px; padding: 16px; min-width: 0; }
.card-title { display:flex; flex-wrap:wrap; gap:6px; align-items:center; justify-content:space-between; }
.status { border: 1px solid var(--vscode-panel-border); padding: 3px 8px; border-radius: 20px; font-size: .85em; }
.status[data-status="physical-pass"] { color: var(--vscode-testing-iconPassed); }
.status[data-status="physical-fail"] { color: var(--vscode-testing-iconFailed); }
.status[data-status="simulated"], .status[data-status="unavailable"] { color: var(--vscode-editorWarning-foreground); }
.evidence { color: var(--vscode-descriptionForeground); min-height: 2.8em; }
.controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: end; }
label { flex: 1; min-width: 150px; font-size: .9em; }
select { display: block; width: 100%; margin-top: 5px; background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border: 1px solid var(--vscode-dropdown-border); padding: 7px; font: inherit; }
#summary { font-weight: 600; }
`;
export function stateMessage(run: PhysicalRun) {
  const snapshot = run.snapshot();
  return {
    type: 'state',
    binding: bindingEvidence(snapshot.candidate),
    summary: Object.entries(snapshot.counts)
      .map(
        ([status, count]) =>
          statusLabels[status as keyof typeof statusLabels] + ': ' + count,
      )
      .join(' | '),
    rows: snapshot.rows.map((row) => ({
      ...row,
      statusLabel: statusLabels[row.status],
    })),
  };
}

function cards(run: PhysicalRun): string {
  const snapshot = run.snapshot();
  return definitions
    .map((check) => {
      const result = snapshot.rows.find((row) => row.check === check.id);
      const status = result?.status ?? 'pending';
      const options = observations(check)
        .map(
          (option) =>
            '<option value="' +
            escape(option.id) +
            '"' +
            (option.id === result?.id ? ' selected' : '') +
            '>' +
            escape(statusLabels[option.status] + ' — ' + option.note) +
            '</option>',
        )
        .join('');
      return (
        '<article class="card" data-check="' +
        check.id +
        '"><div class="card-title"><h2>' +
        escape(check.title) +
        '</h2><span class="status" data-status="' +
        status +
        '">' +
        escape(statusLabels[status]) +
        '</span></div><p>' +
        escape(check.procedure) +
        '</p><p class="evidence">' +
        escape(result?.note ?? 'Not evaluated.') +
        '</p><div class="controls"><label>Manual evidence<select aria-label="' +
        escape(check.title + ' observation') +
        '">' +
        options +
        '</select></label><button type="button">Record</button></div></article>'
      );
    })
    .join('');
}
export function physicalLabHtml(nonce: string, run: PhysicalRun): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-${escape(nonce)}'; style-src 'unsafe-inline';"><title>Cardputer ADV physical validation</title><style>${css}</style></head><body>
<h1>Cardputer ADV · Physical validation</h1>
<p>BSST-021 · Selected profile <strong>${escape(run.profile)}</strong> · Manual operator checklist</p>
<div class="hero"><strong>This panel has not connected to or tested any device.</strong><p>Record physical pass/fail only after personally observing the board. Simulation and unavailable results never count as physical passes. No ports, firmware commands, NVS writes or network scans are performed by this panel.</p></div>
<p><strong>Preparation:</strong> use First connection setup separately. ${escape(historicalEvidence(run.latest))} Historical build results are not linked to the board or binary.</p>
<p id="binding">${escape(stateMessage(run).binding)}</p><div class="toolbar"><button id="link" type="button">Link verified candidate (manual)</button><button id="export" type="button">Export local report (.txt)</button><button id="reset" class="secondary" type="button">Reset checklist</button></div>
<p id="summary" role="status">${escape(stateMessage(run).summary)}</p>
<p>Choose an evidence note and press Record. The session is temporary until exported. Closing the panel or changing workspace discards unexported observations. No private notes or device identifiers are accepted.</p>
<section class="grid" aria-label="Manual physical checklist">${cards(run)}</section>
<script nonce="${escape(nonce)}">${physicalLabScript}</script></body></html>`;
}
