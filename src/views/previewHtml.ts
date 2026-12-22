// Original vector/CSS artwork. Fixed local text only; no workspace interpolation.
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

function keyMarkup(): string {
  return keyboard
    .map(
      (row) =>
        `<div class="key-row">${row
          .map(
            (key) =>
              `<span class="key ${accent[key] ?? ''}"><span>${key}</span><i></i></span>`,
          )
          .join('')}</div>`,
    )
    .join('');
}

export function previewHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none';">
<title>BasaltOS Simulator</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; padding: 18px; color: var(--vscode-editor-foreground); background: var(--vscode-editor-background); font: var(--vscode-font-size) var(--vscode-font-family); }
  .toolbar { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; max-width: 860px; margin: auto; padding-bottom: 14px; border-bottom: 1px solid var(--vscode-panel-border); }
  h1 { font-size: 15px; font-weight: 600; margin: 0; }
  .badge { color: var(--vscode-descriptionForeground); font-size: 12px; }
  main { max-width: 860px; margin: 24px auto; }
  figure { margin: 0; }
  .device { width: 100%; max-width: 760px; margin: 0 auto; container-type: inline-size; padding: 1.6%; border-radius: 3%; background: linear-gradient(145deg,#eeefef,#b8bdbf); color: #24292c; border: 2px solid #d5d9db; box-shadow: inset 0 0 0 2px #a5a9ac, 0 8px 0 #515759, 0 18px 28px #0005; }
  .top { display: grid; grid-template-columns: 25% 35% 36%; gap: 2%; align-items: center; padding: 1%; }
  .brand { display: grid; align-content: center; border: 1px solid #aeb5b7; border-radius: 7%; background: #e8ebeb; padding: 9%; font-weight: 700; font-size: 2.5cqw; line-height: 1.1; }
  .brand strong { font-size: 5.3cqw; letter-spacing: .3cqw; }
  .brand small { margin-top: 1cqw; font-size: 1.8cqw; font-weight: 400; }
  .display { aspect-ratio: 240 / 135; background: #080808; border: 3px solid #35393c; border-radius: 5%; box-shadow: 0 0 0 2px #8f9495; display: grid; place-items: center; color: #ff922b; overflow: hidden; }
  .display svg { width: 94%; height: auto; }
  .module { aspect-ratio: 1.48; border: 3px solid #2d3438; border-radius: 6%; background: #eceeed; padding: 5%; display: grid; grid-template-columns: auto 1fr; gap: 5%; align-items: center; }
  .module strong { color: #a63d30; font-size: 3.2cqw; writing-mode: vertical-rl; transform: rotate(180deg); }
  .module small { font-size: 1.55cqw; line-height: 1.2; }
  .pins { display: grid; grid-template-columns: repeat(5,1fr); gap: .45cqw; grid-column: 1 / -1; }
  .pins i { background: #6bb5c4; border-radius: 50%; aspect-ratio: 1; }
  .pins i:nth-child(3n) { background: #e9b64d; }
  .pins i:nth-child(4n) { background: #ce879b; }
  .keyboard { display: grid; gap: .7cqw; padding: 2% 1% 1%; }
  .key-row { display: grid; grid-template-columns: repeat(14,minmax(0,1fr)); gap: .6cqw; }
  .key { display: grid; gap: .5cqw; text-align: center; font-size: 2cqw; font-weight: 650; min-width: 0; }
  .key span { border-radius: .2cqw; background: #f0f2f1; height: 3.2cqw; line-height: 3.2cqw; white-space: nowrap; overflow: hidden; }
  .key i { display: block; margin: 0 auto; background: linear-gradient(#343838,#141717); border: 1px solid #151818; border-radius: 40%; width: 79%; height: 2.7cqw; box-shadow: 0 1px 2px #0007; }
  .key.orange span { background: #ee7a31; color: #181818; }
  .key.blue span { background: #7ab6d3; color: #181818; }
  .key.green span { background: #8ac8a7; color: #181818; }
  figcaption { text-align: center; margin: 24px 0 16px; color: var(--vscode-descriptionForeground); }
  .controls { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px; border-top: 1px solid var(--vscode-panel-border); padding-top: 16px; }
  button { font: inherit; border: 1px solid var(--vscode-button-border, var(--vscode-panel-border)); border-radius: 4px; padding: 8px 12px; background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  button:disabled { opacity: .6; cursor: not-allowed; }
  .notice { margin: 18px auto 0; max-width: 640px; text-align: center; color: var(--vscode-descriptionForeground); line-height: 1.5; }
  @media (max-width: 460px) { body { padding: 10px; } main { margin-top: 18px; } .module { border-width: 1px; } .display { border-width: 1px; } .key i { border-width: 0; } }
</style>
</head>
<body>
<header class="toolbar"><h1>BasaltOS Simulator</h1><span class="badge">Appearance: Cardputer ADV</span></header>
<main>
<figure>
<div class="device" role="img" aria-label="Illustrated Cardputer ADV with a static BasaltOS sample screen and four keyboard rows">
<div class="top">
<div class="brand">CARDPUTER<strong>ADV</strong><small>Mic &middot; M5Stack</small></div>
<div class="display">
<svg viewBox="0 0 240 135" aria-hidden="true">
<text x="8" y="12" font-family="monospace" font-size="8" fill="#ff922b">BasaltOS / PREVIEW</text>
<path d="M8 16H232 M22 87L83 52L119 29L151 57L218 87H22 M69 82L119 29L103 65L125 57L151 82" stroke="#ff922b" stroke-width="2" fill="none" stroke-linejoin="round"/>
<text x="120" y="114" text-anchor="middle" font-family="monospace" font-size="25" fill="#ff922b">BasaltOS</text>
</svg>
</div>
<div class="module"><strong>STAMP</strong><small>S3A<br>ESP32-S3<br>USB<br>GPIO</small><div class="pins"><i></i><i></i><i></i><i></i><i></i></div></div>
</div>
<div class="keyboard" aria-hidden="true">${keyMarkup()}</div>
</div>
<figcaption>Cardputer ADV &middot; 240 &times; 135 px &middot; Design preview</figcaption>
</figure>
<div class="controls" aria-label="Future simulator controls">
<button disabled>Start</button><button disabled>Stop</button><button disabled>Restart</button><button disabled>Capture</button>
</div>
<p class="notice">Static interface preview. Live display, virtual keyboard and simulator controls are not connected yet. Use the Studio sidebar to configure, build or launch the existing native simulator.</p>
</main>
</body>
</html>`;
}
