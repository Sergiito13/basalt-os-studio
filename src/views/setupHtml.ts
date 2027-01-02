import type { HistoryEntry } from '../build/firmwareHistory';
import { type Artifact, artifactParts } from '../setup/artifact';
import type { Preflight } from '../setup/preflight';
import { escapeHtml as escape } from './htmlEscape';

function row(name: string, state: string, detail: string): string {
  return (
    '<li><strong>' +
    escape(name) +
    '</strong><span class="badge">' +
    escape(state) +
    '</span><p>' +
    escape(detail) +
    '</p></li>'
  );
}
function artifactRow(artifact: Artifact): string {
  const hint =
    'Profile and provenance not established; not verified for flashing.';
  if (artifact.state === 'observed')
    return row(
      'Local firmware candidate',
      artifact.integrity,
      artifact.bytes + ' B | SHA-256: ' + artifact.sha256 + '. ' + hint,
    );
  return row(
    'Local firmware candidate',
    'N/D',
    artifact.state === 'missing'
      ? 'No regular file at ' +
          artifactParts.join('/') +
          '. This is only the optional legacy path. Studio uses disposable build directories and retains verified archives when available.'
      : 'Unsafe, unreadable, empty or oversized artifact. Do not use it.',
  );
}
function historyRow(latest?: HistoryEntry): string {
  const metric = latest?.firmware;
  if (!latest || !metric)
    return row(
      'Flash reserve',
      'N/D',
      latest
        ? 'Latest attempt: ' +
            latest.status +
            ' on ' +
            new Date(latest.time).toISOString() +
            '. No validated metrics; review the task output.'
        : 'No completed attempt for this profile. Use Configure/build ADV firmware and review its task output.',
    );
  const pass = latest.status === 'passed' && metric.remaining >= metric.minimum;
  return row(
    'Historical flash reserve',
    pass ? 'Past gate passed' : 'Review past failure',
    metric.image +
      ' / ' +
      metric.capacity +
      ' B; free ' +
      metric.remaining +
      ' B, minimum ' +
      metric.minimum +
      ' B. Attempt: ' +
      latest.status +
      ' on ' +
      new Date(latest.time).toISOString() +
      '. Not bound to the current source or candidate binary.',
  );
}

const stylesheet = `
body { max-width: 860px; margin: 0 auto; padding: 26px; font-family: var(--vscode-font-family); color: var(--vscode-foreground); }
h1 { margin-bottom: 4px; font-size: 1.8rem; } h2 { font-size: 1.2rem; margin-top: 26px; }
p { line-height: 1.5; overflow-wrap: anywhere; }
ul { padding: 0; list-style: none; } li { border-bottom: 1px solid var(--vscode-panel-border); padding: 12px 0; }
li p { margin: 6px 0 0; color: var(--vscode-descriptionForeground); }
.badge { display: inline-block; font-size: 0.9em; margin-left: 12px; padding: 3px 8px; border: 1px solid var(--vscode-panel-border); border-radius: 6px; }
.note { border-left: 4px solid var(--vscode-editorWarning-foreground); background: var(--vscode-textBlockQuote-background); padding: 12px 16px; }
ol li { line-height: 1.6; } code { overflow-wrap: anywhere; }
`;
export function setupHtml(data: Preflight): string {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';"><title>Cardputer ADV setup</title><style>${stylesheet}</style></head><body>
<h1>Cardputer ADV · First connection</h1>
<p>BSST-019 · ${escape(data.project)} · selected firmware profile: <strong>${escape(data.profile)}</strong></p>
<p class="note"><strong>Offline readiness snapshot, not permission to flash.</strong> Rerun First connection setup after changing tools, source or profile. No physical device or port queried; no firmware command executed.</p>
<h2>1. Local preparation</h2><ul>
${row('BasaltOS checkout', 'Recognized', 'Trusted local project selected.')}
${row('ADV workflow', data.workflow ? 'Present' : 'Unavailable', 'Expected offline build script and firmware CMake project.')}
${data.tools.map(({ name, state, detail }) => row(name, state, detail)).join('')}
</ul><h2>2. Firmware evidence</h2><ul>${data.savedFirmware ? row('Archived firmware', data.savedFirmware.complete ? 'Complete verified package' : 'Application only', data.savedFirmware.entry.status + ' | ' + data.savedFirmware.entry.source + ' | SHA-256 ' + data.savedFirmware.entry.sha256 + '; not proof of installed board.') : row('Archived firmware', 'N/D', 'No verified saved archive for selected profile.')}${artifactRow(data.artifact)}${historyRow(data.latest)}</ul>
<p>Don't treat a checksum as authenticity. Only a separate, reviewed build/source/profile record can establish provenance. Signed or extended image formats are not validated here.</p>
<h2>3. First device checklist</h2><ol>
<li>Resolve any missing local tools. Run Configure desktop simulator, Build host targets and Run host tests explicitly.</li>
<li>Choose the same ADV profile in Configure/build ADV firmware, check the task result and verify the actual flash reserve. Interactive is the normal first-boot candidate; smoke and diagnostics are test profiles.</li>
<li>Obtain a reviewed firmware artifact with matching build/profile provenance. No flash action is provided by this panel.</li>
<li>Physical ADV: pending. Verify board revision, power and USB cable, then follow the separate approved board procedure. Never assume a successful simulation is a hardware test.</li>
<li>After authorized deployment: manually verify boot, keyboard, LCD, microSD, battery, heap and stack margins, and recovery. No physical result is asserted.</li>
</ol><p>Studio serial state (existing session only): ${escape(data.serial)}. No ports scanned, opened or changed. Connect read-only separately only when appropriate.</p>
</body></html>`;
}
