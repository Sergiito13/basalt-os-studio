// Original vector/CSS artwork. Fixed local text only; no workspace interpolation.
import {
  type Appearance,
  appearances,
  defaultAppearance,
} from '../core/appearance';
import { appearanceStyles } from './appearanceStyles';
import { previewScript } from './previewScript';
const keyboard = [
  [
    'esc',
    '1!',
    '2@',
    '3#',
    '4$',
    '5%',
    '6^',
    '7&',
    '8*',
    '9(',
    '0)',
    '-_',
    '=+',
    'del',
  ],
  ['tab', 'Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P', '[{', ']}', '\\'],
  [
    'fn',
    'Aa',
    'A',
    'S',
    'D',
    'F',
    'G',
    'H',
    'J',
    'K',
    'L',
    ';:',
    "'&quot;",
    'ok',
  ],
  [
    'ctrl',
    'opt',
    'alt',
    'Z',
    'X',
    'C',
    'V',
    'B',
    'N',
    'M',
    '&lt;',
    '&gt;',
    '/?',
    'space',
  ],
] as const;

const accent: Readonly<Record<string, string>> = {
  esc: 'orange',
  fn: 'orange',
  Aa: 'blue',
  opt: 'green',
};

function keyCode(label: string): string {
  const controls: Readonly<Record<string, string>> = {
    esc: '27',
    del: '8',
    tab: '9',
    fn: 'fn',
    Aa: 'shift',
    ok: '13',
    ctrl: 'unsupported',
    opt: 'unsupported',
    alt: 'unsupported',
    space: '32',
    '&lt;': '44',
    '&gt;': '46',
  };
  return controls[label] ?? String(label.toLowerCase().charCodeAt(0));
}

const legends: Readonly<Record<string, readonly [string, string?, string?]>> = {
  esc: ['esc', '~'],
  '1!': ['1', '!'],
  '2@': ['2', '@'],
  '3#': ['3', '#'],
  '4$': ['4', '$'],
  '5%': ['5', '%'],
  '6^': ['6', '^'],
  '7&': ['7', '&amp;'],
  '8*': ['8', '*'],
  '9(': ['9', '('],
  '0)': ['0', ')'],
  '-_': ['_', '-'],
  '=+': ['=', '+'],
  del: ['del', '⬅'],
  '[{': ['[', '{'],
  ']}': [']', '}'],
  '\\': ['&#92;', '|'],
  ';:': [';', ':', '▲'],
  "'&quot;": ["'", '&quot;'],
  ok: ['ok', '↵'],
  '&lt;': [',', '&lt;', '◀'],
  '&gt;': ['.', '&gt;', '▼'],
  '/?': ['/', '?', '▶'],
  space: ['␣'],
};
function legendMarkup(key: string): string {
  const [main, alternate, direction] = legends[key] ?? [key];
  return `<span class="legend"><b>${main}</b>${alternate ? `<em>${alternate}</em>` : ''}${direction ? `<s aria-hidden="true">${direction}</s>` : ''}</span>`;
}

function keyMarkup(): string {
  return keyboard
    .map(
      (row) =>
        `<div class="key-row">${row
          .map(
            (key) =>
              `<button disabled type="button" class="key ${accent[key] ?? ''}" data-key="${keyCode(key)}" ${key === 'fn' ? 'id="fn" aria-pressed="false"' : key === 'Aa' ? 'id="shift" aria-pressed="false"' : ''}>${legendMarkup(key)}<i aria-hidden="true"></i></button>`,
          )
          .join('')}</div>`,
    )
    .join('');
}

export function previewHtml(
  nonce: string,
  appearance: Appearance = defaultAppearance,
  resources?: { script: string; model: string; source: string },
): string {
  const options = Object.entries(appearances)
    .map(
      ([id, label]) =>
        `<option value="${id}"${id === appearance ? ' selected' : ''}>${label}</option>`,
    )
    .join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; base-uri 'none'; form-action 'none';${resources ? ` connect-src ${resources.source};` : ''}">
<title>BasaltOS Simulator</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px; color: var(--vscode-editor-foreground); background: var(--vscode-editor-background); font: var(--vscode-font-size) var(--vscode-font-family); }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; max-width: 860px; margin: auto; padding-bottom: 14px; border-bottom: 1px solid var(--vscode-panel-border); }
  h1 { font-size: 15px; font-weight: 600; margin: 0; }
  .badge { color: var(--vscode-descriptionForeground); font-size: 12px; }
  main { max-width: 1040px; margin: 24px auto; }
  figure { max-width: 860px; margin: 0 auto; }
  .toolbar-options { display:flex; flex-wrap:wrap; gap:12px; align-items:center; }
  .adv3d { max-width:860px; margin:0 auto 24px; } .adv3d-host { height:clamp(300px,48vw,480px); } .adv3d-host canvas { display:block; width:100%; height:100%; } .adv3d-host:focus-within { outline:1px solid var(--vscode-focusBorder); } .adv3d[hidden] { display:none; } main:has(#adv3d:not([hidden]) #adv3d-host[data-ready="true"]) > figure { display:none; }
  .zoom-panel[hidden] { display:none; }
  .zoom-panel { margin:0 auto 24px; padding:12px; border:1px solid var(--vscode-panel-border); border-radius:8px; }
  #replay-draft, #suite-queue, #suite-results { white-space: pre-wrap; overflow-wrap: anywhere; padding: 10px; background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); border-radius: 4px; }
  .zoom-header { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; }
  .zoom-header h2 { font-size:14px; margin:0; }
  .zoom-panel canvas { display:block; margin:0 auto; max-width:100%; height:auto; aspect-ratio:240 / 135; image-rendering:pixelated; background:#000; outline-offset:2px; }
  .zoom-panel[data-zoom="2"] canvas { width:480px; }
  .zoom-panel[data-zoom="3"] canvas { width:720px; }
  .zoom-panel[data-zoom="4"] canvas { width:960px; }
  .zoom-panel canvas:focus-visible { outline:2px solid var(--vscode-focusBorder); }
  .zoom-hint { margin:10px 0 0; text-align:center; font-size:12px; color:var(--vscode-descriptionForeground); }

  .device { width: 100%; max-width: 760px; margin: 0 auto; container-type: inline-size; padding: 1.6%; border-radius: 3%; background: linear-gradient(145deg,#eeefef,#b8bdbf); color: #24292c; border: 2px solid #d5d9db; box-shadow: inset 0 0 0 2px #a5a9ac, 0 8px 0 #515759, 0 18px 28px #0005; }
  .top { display: grid; grid-template-columns: 25% 35% 36%; gap: 2%; align-items: center; padding: 1%; }
  .brand { display: grid; align-content: center; border: 1px solid #aeb5b7; border-radius: 7%; background: #e8ebeb; padding: 9%; font-weight: 700; font-size: 2.5cqw; line-height: 1.1; }
  .brand strong { font-size: 5.3cqw; letter-spacing: .3cqw; }
  .brand small { margin-top: 1cqw; font-size: 1.8cqw; font-weight: 400; }
  .display {  background: #080808; border: 3px solid #35393c; border-radius: 5%; box-shadow: 0 0 0 2px #8f9495; display: grid; place-items: center; color: #ff922b; overflow: hidden; }
  .display canvas { display:block; width: 100%; height: auto; aspect-ratio: 240 / 135; image-rendering: pixelated; outline-offset: -2px; }
  .module { aspect-ratio: 1.48; border: 3px solid #2d3438; border-radius: 6%; background: #eceeed; padding: 5%; display: grid; grid-template-columns: auto 1fr; gap: 5%; align-items: center; }
  .module strong { color: #a63d30; font-size: 3.2cqw; writing-mode: vertical-rl; transform: rotate(180deg); }
  .module small { font-size: 1.55cqw; line-height: 1.2; }
  .pins { display: grid; grid-template-columns: repeat(5,1fr); gap: .45cqw; grid-column: 1 / -1; }
  .pins i { background: #6bb5c4; border-radius: 50%; aspect-ratio: 1; }
  .pins i:nth-child(3n) { background: #e9b64d; }
  .pins i:nth-child(4n) { background: #ce879b; }
  .keyboard { display: grid; gap: .7cqw; padding: 2% 1% 1%; }
  .key-row { display: grid; grid-template-columns: repeat(14,minmax(0,1fr)); gap: .6cqw; }
  .key { border: 0; padding: 0; background: transparent; color: #24292c; display: grid; gap: .5cqw; text-align: center; font-size: 2cqw; font-weight: 650; min-width: 0; }
  .key span { border-radius: .2cqw; background: #f0f2f1; height: 3.2cqw; line-height: 3.2cqw; white-space: nowrap; overflow: hidden; }
  .key i { display: block; margin: 0 auto; background: linear-gradient(#343838,#141717); border: 1px solid #151818; border-radius: 40%; width: 79%; height: 2.7cqw; box-shadow: 0 1px 2px #0007; }
  .key.orange span { background: #ee7a31; color: #181818; }
  .key.blue span { background: #7ab6d3; color: #181818; }
  .key:focus-visible { outline: 2px solid #eb7c29; }
  .key[aria-pressed=true] span { outline: 2px solid #eb7c29; }
  .key.green span { background: #8ac8a7; color: #181818; }
  figcaption { text-align: center; margin: 24px 0 16px; color: var(--vscode-descriptionForeground); }
  .controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; border-top: 1px solid var(--vscode-panel-border); padding-top: 16px; }
  button { font: inherit; border: 1px solid var(--vscode-button-border, var(--vscode-panel-border)); border-radius: 4px; padding: 8px 12px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  button:disabled { opacity: .6; cursor: not-allowed; }
  .energy-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:8px; margin:12px 0; } .energy-grid > div { border:1px solid var(--vscode-panel-border); padding:10px; border-radius:4px; } .energy-grid dt { color:var(--vscode-descriptionForeground); font-size:12px; } .energy-grid dd { margin:6px 0 0; font-weight:600; } #energy-timeline { max-height:220px; overflow:auto; white-space:pre-wrap; }
  .visual-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(240px,1fr)); gap:12px; margin:12px 0; } .visual-grid > div { border:1px solid var(--vscode-panel-border); padding:8px; border-radius:4px; } .visual-grid canvas { width:100%; max-width:480px; }
  .notice { margin: 18px auto 0; max-width: 640px; text-align: center; color: var(--vscode-descriptionForeground); line-height: 1.5; }
  @media (max-width: 460px) { body { padding: 10px; } main { margin-top: 18px; } .module { border-width: 1px; } .display { border-width: 1px; } .key i { border-width: 0; } }
  ${appearanceStyles}
</style>
</head>
<body>
<header class="toolbar"><h1>BasaltOS Simulator</h1><div class="toolbar-options"><label class="appearance-picker" for="appearance">Appearance <select id="appearance" aria-label="Simulator appearance">${options}</select></label><label class="appearance-picker" for="zoom">LCD zoom <select id="zoom" aria-label="LCD zoom"><option value="1">1× · Device</option><option value="2">2×</option><option value="3">3×</option><option value="4">4×</option></select></label>${resources ? `<button type="button" id="adv3d-toggle">Flat view</button>` : ''}</div></header>
<main>
<section class="zoom-panel" id="zoom-panel" data-zoom="1" aria-label="Magnified live LCD" hidden><div class="zoom-header"><h2 id="zoom-title">Magnified LCD</h2><button id="zoom-close" type="button">Return to device</button></div><canvas id="zoom-lcd" width="240" height="135" tabindex="0" aria-label="Magnified live BasaltOS screen; click for keyboard input"></canvas><p class="zoom-hint">Same live frame · pixel-perfect scaling · fits available width. Click the enlarged display to type.</p></section>
${resources ? `<section class="adv3d" id="adv3d"><div class="adv3d-host" id="adv3d-host" data-model="${resources.model}"></div><p class="skin-note">Official CAD geometry · drag to rotate · scroll to zoom · click a key. This is a visual simulator, not connected hardware.</p></section>` : ''}
<figure>
<div class="device" id="device" data-appearance="${appearance}" aria-label="Interactive BasaltOS simulator">
<div class="top">
<div class="brand"><div class="brand-adv">CARDPUTER<strong>ADV</strong><small></small></div><div class="brand-classic"><b>CARD</b><strong>COMPUTER</strong><small>Mic &middot; Data / Clk</small></div><div class="brand-zero"><span>CARDPUTER</span><strong>ZERO</strong><small>ESC HOME</small></div><i class="mic-mark" aria-hidden="true"></i></div>
<div class="display">
<canvas id="lcd" width="240" height="135" tabindex="0" aria-label="Live BasaltOS screen; click for keyboard input"></canvas>
</div>
<div class="emboss" aria-hidden="true">M5</div><div class="module"><strong class="stamp-detail">STAMP <em class="stamp-adv">S3A</em><em class="stamp-classic">S3</em></strong><small class="stamp-detail">S3A<br>ESP32-S3<br>USB<br>GPIO</small><div class="stamp-print" aria-hidden="true"><em>ESP32-S3</em><b>3D ANT</b><small>BTN</small><span>M5</span><b>USB</b><span>GPIO</span><span>ADC</span><small>RST</small></div><div class="pins stamp-detail" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="zero-power"><b>POWER</b><i aria-hidden="true"></i><small>USB-C</small><span>CHG &middot; LOCK</span></div></div><i class="screw screw-left" aria-hidden="true">✦</i><i class="screw screw-right" aria-hidden="true">✦</i><i class="mic-slots" aria-hidden="true"></i>
</div>
<div class="keyboard" aria-label="Virtual keyboard">${keyMarkup()}</div>
</div>
<figcaption id="skin-caption">${appearances[appearance]} &middot; 240 &times; 135 px &middot; Live simulator</figcaption>
<p class="skin-note">Appearance only &middot; same ADV emulation and live session</p>
</figure>
<div class="controls" aria-label="Simulator controls">
<button type="button" data-action="start">Start</button><button type="button" data-action="stop" disabled>Stop</button><button type="button" data-action="restart" disabled>Restart</button>
<button type="button" data-key="128" disabled aria-label="Left">←</button><button type="button" data-key="130" disabled aria-label="Up">↑</button><button type="button" data-key="131" disabled aria-label="Down">↓</button><button type="button" data-key="129" disabled aria-label="Right">→</button>
</div>
<p class="notice" id="status" role="status">Stopped</p><p class="notice">Isolated RAM-only demo. Click the display for physical keyboard input. Click Fn or Aa to keep it pressed; click again to release. Fn + arrow labels for navigation; Fn+1/Fn+2 for help/palette. If locked, the public demo key is studio. No real PIN, device or host data is used.</p>
<details class="zoom-panel" id="diagnostics">
<summary>Diagnostics and peripheral laboratory (RAM-only, BSST-017)</summary>
<p>Start the capabilities lab to open the native Monitor capability screen. The six existing fault controls test the simulated adapters; the live LCD and seven last-observed core states show the results. Restore a lost keyboard or LCD with these controls. No physical hardware is touched.</p>
<button type="button" data-action="startCapabilities">Start capabilities lab</button>
<p id="capability-status" role="status">Capabilities unavailable until the BSF6 bridge is running.</p>
<pre id="capability-states" aria-label="Last observed hardware capabilities"></pre>
<p id="diagnostic-status" role="status">Unavailable until the diagnostics bridge is running.</p>
<p>ESP32 RAM / flash: unavailable in host simulation. No hardware or host files are touched.</p>
<div aria-label="Controlled simulated faults">
<button type="button" data-diagnostic="135" disabled>Remove microSD</button>
<button type="button" data-diagnostic="136" disabled>Restore microSD</button>
<button type="button" data-diagnostic="137" disabled>Lose keyboard</button>
<button type="button" data-diagnostic="138" disabled>Restore keyboard</button>
<button type="button" data-diagnostic="139" disabled>Lose LCD</button>
<button type="button" data-diagnostic="140" disabled>Restore LCD</button>
<button type="button" id="diagnostic-export" disabled>Export JSON</button>
</div>
<p>Restart above resets all injected faults and the RAM-only journal. Keyboard and LCD losses are modeled at the simulator boundary, not physical driver tests.</p>
<pre id="diagnostic-events" aria-label="Latest system events"></pre>
</details>
<details class="zoom-panel" id="hardware-lab">
<summary>Hardware self-check laboratory (simulated host)</summary>
<p>Start the hardware lab with a rebuilt BSF3 bridge. Open Apps → Monitor (or terminal <code>monitor</code>), then move down to System Diagnostics (page 4). Fn+1/F1 opens the actual BasaltOS self-check. The LCD above shows the genuine native render, including five RGB patterns.</p>
<button type="button" data-action="startHardware">Start hardware lab</button>
<p id="hardware-status" role="status">Hardware lab not connected. No physical measurements.</p>
<p id="hardware-observations">microSD simulated; battery unavailable. No physical device connection.</p>
<div aria-label="Hardware self-check controls">
<button type="button" data-hardware-key="132" data-hardware-role="open" disabled>Open self-check (Fn+1)</button>
<button type="button" data-hardware-key="13" data-hardware-role="confirm" disabled>Confirm / start (OK)</button>
<button type="button" data-hardware-key="133" data-hardware-role="fail" disabled>Fail (Fn+2)</button>
<button type="button" data-hardware-key="132" data-hardware-role="skip" disabled>Skip (Fn+1)</button>
<button type="button" data-hardware-key="27" data-hardware-role="cancel" disabled>Cancel (Esc)</button>
<button type="button" data-hardware-key="128" data-hardware-role="direction" disabled>Left</button>
<button type="button" data-hardware-key="129" data-hardware-role="direction" disabled>Right</button>
<button type="button" data-hardware-key="130" data-hardware-role="direction" disabled>Up</button>
<button type="button" data-hardware-key="131" data-hardware-role="direction" disabled>Down</button>
</div>
<p>Results apply only to the host simulation. No battery, pixel, electronic or storage-media certification is claimed.</p>
</details>
<details class="zoom-panel" id="standby-bank">
<summary>Standby power bank (SIM)</summary>
<p>Run the actual ordinary BSF1 companion bridge in a fresh RAM-only demo. The fixed route selects safe standby in Battery settings, observes a fully black LCD, waits through four inactive poll replies, wakes with one demo key and verifies an exact authenticated return using the public demo key. Each check requires a complete native frame. No physical device or host power control.</p>
<button type="button" data-action="startStandby">Run standby bank</button>
<button type="button" data-action="cancelStandby" disabled>Cancel standby bank</button>
<p id="standby-status" role="status">No standby test yet. Stop other simulator modes before starting.</p>
<h3>Observed BSF1 timeline</h3><pre id="standby-timeline" aria-label="Standby bank acknowledged observations">No observations yet.</pre>
<p>Only explicit locked standby is exercised here. Four inactive replies are not a physical timing or automatic timeout test. Use the independent BSF4 Energy laboratory below for simulated inactivity deadlines. Current, consumption, battery health, temperature and physical wake latency: N/D. Manual key input cancels the bank without dispatch; Stop or Restart starts a fresh demo. If the companion lacks this feature, the bank stops without entering its demo authentication sequence.</p>
</details>
<details class="zoom-panel" id="energy-lab">
<summary>Energy laboratory (SIM)</summary>
<p>Start the isolated BSF4 bridge. Advance to each inactivity deadline without waiting, use the public demo keyboard to test wake, and inject synthetic battery readings. No physical device or host power control.</p>
<button type="button" data-action="startEnergy">Start energy lab</button>
<p id="energy-status" role="status">Energy lab not connected. Rebuild the BSF4 bridge.</p>
<dl class="energy-grid" aria-label="Power policy observations">
<div><dt>Logical display brightness</dt><dd id="energy-brightness">N/D</dd></div>
<div><dt>Synthetic battery</dt><dd id="energy-battery">N/D</dd></div>
<div><dt>Periodic LCD updates allowed</dt><dd id="energy-transfer">N/D</dd></div>
<div><dt>Next inactivity deadline (SIM)</dt><dd id="energy-deadline">N/D</dd></div>
<div><dt>Wake count</dt><dd id="energy-wakes">N/D</dd></div>
<div><dt>Host wake-to-render</dt><dd id="energy-wake-ms">N/D</dd></div>
<div><dt>Host first-key dispatch processing</dt><dd id="energy-key-ms">N/D</dd></div>
</dl>
<div aria-label="Energy simulation controls">
<button type="button" data-energy="141" disabled>Advance to next idle deadline</button>
<button type="button" data-energy="142" disabled>Logical off</button>
<button type="button" data-energy="143" disabled>Wake</button>
<button type="button" data-energy="144" disabled>Battery 15% (low)</button>
<button type="button" data-energy="145" disabled>Battery 5% (critical)</button>
<button type="button" data-energy="146" disabled>Battery 30% (recover)</button>
<button type="button" data-energy="147" disabled>Missing battery reading</button>
</div>
<p>Default core profile: 30 s / 120 s total inactivity, idle brightness 20%. First key from long idle/off wakes without navigating. At critical battery, recovery needs a valid sample above 5%, then wake; N/D does not clear critical state.</p>
<h3>Accumulated state dwell (SIM clock)</h3><pre id="energy-dwell">N/D</pre>
<h3>Observed transition timeline (last 32)</h3><pre id="energy-timeline" aria-label="Observed energy timeline"></pre>
<p>Physical wake latency, current, consumption (mWh), battery health and temperature: N/D. Host timings exclude the pipe and webview paint. Dwell includes simulated time advances; no estimate of real energy use. Off uses a RAM-only checkpoint. Restart clears this lab.</p>
</details>
<details class="zoom-panel" id="storage-lab">
<summary>microSD laboratory (SIM)</summary>
<p>Start the isolated BSF5 bridge. In the actual LCD open <code>monitor</code> (or Apps → Monitor), go to page 2 and press Fn+2/F2. Capacity and state below are observations of the native storage manager. No host files, card reader, or physical media are accessed.</p>
<button type="button" data-action="startStorage">Start microSD lab</button>
<h3>File workflow bank (SIM)</h3>
<p>In a fresh RAM-only demo, create <code>/sd/lab.txt</code>, read it empty, edit and confirm saving the fixed six-character text <code>LAB-OK</code>, then read again. After injecting a metadata failure, attempt another save and check that the previous output and used byte count are unchanged. Inject and restore a read error. The bank observes native ACK frames and storage-manager bytes, not a physical card or a parsed file-content checksum.</p>
<button type="button" data-action="startStorageFile">Run file workflow bank</button>
<button type="button" data-action="cancelStorageFile" disabled>Cancel file workflow</button>
<p id="storage-file-status" role="status">No file workflow yet. Stop other simulator modes before starting.</p>
<pre id="storage-file-timeline" aria-label="File workflow acknowledged observations">No observations yet.</pre>
<p>Keep the panel visible. Manual keyboard input cancels without dispatch; manual fault controls are disabled for the bank. Stop or Restart discards the RAM demo. No real file, card, persistence, FAT recovery, or write latency is tested.</p>
<p id="storage-status" role="status">microSD lab not connected. Rebuild the BSF5 bridge.</p>
<dl class="energy-grid" aria-label="Simulated storage observations">
<div><dt>Provider state</dt><dd id="storage-provider">N/D</dd></div>
<div><dt>Card presence (SIM)</dt><dd id="storage-present">N/D</dd></div>
<div><dt>Manager state</dt><dd id="storage-manager">N/D</dd></div>
<div><dt>Capacity (SIM)</dt><dd id="storage-total">N/D</dd></div>
<div><dt>Free (SIM)</dt><dd id="storage-free">N/D</dd></div>
<div><dt>Used (SIM)</dt><dd id="storage-used">N/D</dd></div>
<div><dt>Last operation (SIM)</dt><dd id="storage-result">N/D</dd></div>
<div><dt>Faults injected</dt><dd id="storage-faults">N/D</dd></div>
</dl>
<div aria-label="Simulated capacity">
<button type="button" data-storage="148" disabled>8 GiB</button>
<button type="button" data-storage="149" disabled>32 GiB</button>
<button type="button" data-storage="150" disabled>64 GiB</button>
</div>
<div aria-label="Simulated presence and failures">
<button type="button" data-storage="151" disabled>Remove card</button>
<button type="button" data-storage="152" disabled>Insert card</button>
<button type="button" data-storage="153" disabled>Fail file reads</button>
<button type="button" data-storage="154" disabled>Restore reads</button>
<button type="button" data-storage="155" disabled>Fail metadata</button>
<button type="button" data-storage="156" disabled>Restore metadata</button>
<button type="button" data-storage="157" disabled>Fail cleanup</button>
<button type="button" data-storage="158" disabled>Restore cleanup</button>
</div>
<div aria-label="Native manager keyboard">
<button type="button" data-storage-key="13" disabled>OK / confirm / retry / reconnect</button>
<button type="button" data-storage-key="27" disabled>Esc / close</button>
</div>
<p>Use OK twice to eject. Cleanup pending is not safe to remove; restore cleanup and retry. Reinsertion after intentional ejection stays unmounted until explicit reconnect. Invalid metadata appears as N/D. Read failures exercise actual local file reads, not physical hardware. Restart restores the isolated demo.</p>
</details>
<details class="zoom-panel" id="test-replay">
<summary>Test replay (RAM-only simulator)</summary>
<p>Start the normal demo, unlock it manually and open the launcher. Replay a preset or build your own navigation sequence, one key after each acknowledged frame. No text, PIN, commands or input history are recorded or replayed. Keep the panel visible; any manual simulator input cancels the remaining sequence.</p>
<div aria-label="Predefined navigation test sequences">
<button type="button" id="replay-vertical" disabled>Down / up ×3</button>
<button type="button" id="replay-horizontal" disabled>Right / left ×3</button>
<button type="button" id="replay-cancel" disabled>Cancel replay</button>
</div>
<p id="replay-status" role="status">Start the normal RAM-only demo.</p>
<h3>Sequence editor</h3>
<p>Build a route with direction keys only (1–24 steps). Save one route explicitly to local workspace storage. Drafts are not recorded or automatically saved.</p>
<div aria-label="Add direction to sequence">
<button type="button" data-replay-key="130" aria-label="Add up">Up &uarr;</button>
<button type="button" data-replay-key="131" aria-label="Add down">Down &darr;</button>
<button type="button" data-replay-key="128" aria-label="Add left">Left &larr;</button>
<button type="button" data-replay-key="129" aria-label="Add right">Right &rarr;</button>
</div>
<pre id="replay-draft" aria-label="Sequence draft">0 / 24 steps</pre>
<div aria-label="Edit and replay sequence">
<button type="button" id="replay-undo" disabled>Undo last</button>
<button type="button" id="replay-clear" disabled>Clear draft</button>
<button type="button" id="replay-save" disabled>Save route</button>
<button type="button" id="replay-load" disabled>Restore saved</button>
<button type="button" id="replay-run" disabled>Run route</button>
</div>
<p id="replay-storage-status" role="status">No route saved.</p>
<p>Completion counts acknowledged simulator responses, not a screen assertion or physical hardware validation. No confirmation, deletion or printable keys are sent by the editor.</p>
</details>
<details class="zoom-panel" id="regression-suite">
<summary>Regression suite (RAM-only simulator)</summary>
<p>Build a batch from the presets, the current sequence editor draft and the explicitly saved route. Each addition copies its steps. Up to 6 sequences, 24 direction keys each; the batch is not saved.</p>
<div aria-label="Add route to regression suite">
<button type="button" id="suite-add-vertical">Add down / up</button>
<button type="button" id="suite-add-horizontal">Add right / left</button>
<button type="button" id="suite-add-draft" disabled>Add current draft</button>
<button type="button" id="suite-add-saved" disabled>Add saved route</button>
</div>
<pre id="suite-queue" aria-label="Regression suite queue">0 / 6 sequences</pre>
<div aria-label="Edit and run regression suite">
<button type="button" id="suite-undo" disabled>Remove last</button>
<button type="button" id="suite-clear" disabled>Clear suite</button>
<button type="button" id="suite-run" disabled>Run suite</button>
<button type="button" id="suite-cancel" disabled>Cancel suite</button>
<label><input type="checkbox" id="suite-compare" disabled> Compare the final acknowledged frame with the visual baseline</label>
</div>
<p id="suite-status" role="status">Start the normal RAM-only demo.</p>
<pre id="suite-results" aria-label="Per-sequence acknowledgement results">No execution yet.</pre>
<p id="suite-visual-status" role="status">Visual comparison not requested.</p>
<p>Run from the intended screen. Each sequence continues from the previous screen without resetting. Completion means accepted bridge responses, not a feature or physical hardware pass. Manual input, hiding the panel or stopping cancels the rest; faults or a bridge error fail the active sequence and skip the rest. Set the expected end-screen baseline in the Visual regression laboratory before opting into comparison. The exact final ACK is compared only if the baseline is unchanged and capture remains available; identical pixels are not proof of correct behavior.</p>
</details>
<details class="zoom-panel" id="performance-lab">
<summary>Performance laboratory (BSST-018)</summary>
<p>Stop other sessions first. Start a repeatable, isolated native menu benchmark: 24 alternating down/up requests; the first four warm up the bridge. No hardware, files or network are used by the workload.</p>
<button type="button" data-action="startPerformance">Run performance benchmark</button>
<p id="performance-status" role="status">No measurement yet. Rebuild the BSF7 bridge.</p>
<pre id="performance-latest" aria-label="Latest benchmark"></pre>
<pre id="performance-previous" aria-label="Previous benchmark"></pre>
<p>Keyboard response is host pipe request to decoded LCD frame, not physical latency. Native dispatch includes the menu operation and local task polling; native render includes RGB565 framebuffer and diagnostics encoding. Responses/s is sequential bridge throughput, not FPS of the 3D model. Memory is the bridge process peak resident/working set, not ESP RAM. Physical LCD latency, current and memory: N/D. Restart repeats the same workload; stop and rebuild to compare a new binary on this computer. Comparisons are local, retained only in this Studio session, and use the same workload and units. Avoid other heavy tasks for a fair comparison.</p>
</details>
<details class="zoom-panel" id="visual-lab">
<summary>Visual regression laboratory</summary>
<p>Compare exact 240 &times; 135 native RGB565 pixels. Navigate the RAM-only demo with arrows, Enter and Escape; typing any text disables captures until restart. Keep this panel open while stopping and rebuilding the bridge to compare versions. No snapshots are written to disk.</p>
<button type="button" data-action="visualBaseline" disabled>Set baseline</button>
<button type="button" data-action="visualCurrent" disabled>Capture current</button>
<button type="button" id="visual-clear">Clear snapshots</button>
<p id="visual-status" role="status">No baseline. Start the isolated demo.</p>
<div class="visual-grid">
<div><strong>Baseline</strong><canvas id="visual-baseline" width="240" height="135" aria-label="Baseline framebuffer"></canvas></div>
<div><strong>Current</strong><canvas id="visual-current" width="240" height="135" aria-label="Current framebuffer"></canvas></div>
<div><strong>Changed pixels</strong><canvas id="visual-diff" width="240" height="135" aria-label="Changed pixels in orange"></canvas></div>
</div>
<p>Orange means a changed pixel, black means unchanged. Dynamic clocks, cursors and different selected menus count as changes. Compare the same screen and state; this is not physical LCD validation.</p>
</details>
<details class="zoom-panel" id="recovery-lab">
<summary>Recovery laboratory (BSST-016)</summary>
<p>Isolated RAM-only scenarios. Stop the current session first. Every scenario starts locked; use the public simulator key <code>studio</code>.</p>
<div aria-label="Recovery scenarios">
<button type="button" data-action="startRecoveryInterrupted">Interrupted boot (watchdog)</button>
<button type="button" data-action="startRecoveryCorrupt">Corrupted settings (CRC)</button>
<button type="button" data-action="startRecoveryStable">Watchdog after stable boot</button>
</div>
<p>After the boot trace, try an invalid key first. Unlock with the demo key. On interrupted boot, Fn+1 restores previous preferences without writing. On corrupt settings, Fn+2 then OK requests a reset of the synthetic record only. On stable boot, normal unlock must open the menu. OK opens diagnostics in recovery; Esc returns. The live LCD and event journal are the observed results. Restart repeats the selected scenario; no real NVS, files, PINs or hardware are accessed.</p>
</details>
</main>
<script nonce="${nonce}">${previewScript}</script>
${resources ? `<script nonce="${nonce}" src="${resources.script}"></script>` : ''}
</body>
</html>`;
}
