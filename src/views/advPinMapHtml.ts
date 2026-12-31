import {
  advPins,
  assessAddress,
  assessAssignment,
  capBus,
  firmwareLabels,
  grove,
  isExternal,
  type Role,
  roleLabels,
  sources,
  statusLabels,
} from '../physical/advPinMap';
import { advPinMapScript } from './advPinMapScript';
import { escapeHtml as escape } from './htmlEscape';

const assessmentLabels = {
  conflict: 'Conflict / do not assign',
  'shared-review': 'Documented sharing · review required',
  review: 'Review required',
  unavailable: 'Not established',
};
const css = `
body{margin:0 auto;padding:24px;max-width:1180px;color:var(--vscode-foreground);background:var(--vscode-editor-background);font:var(--vscode-font-size) var(--vscode-font-family)}
h1{font-size:26px;margin:0 0 6px}h2{font-size:16px;margin:0 0 12px}h3{font-size:14px;margin:10px 0}p{line-height:1.55;margin:7px 0}.muted{color:var(--vscode-descriptionForeground)}
.banner{border-left:4px solid var(--vscode-editorWarning-foreground);background:var(--vscode-sideBar-background);padding:10px 14px;margin:16px 0}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr));gap:14px;margin:14px 0}
.card{min-width:0;border:1px solid var(--vscode-panel-border);border-radius:8px;padding:15px;background:var(--vscode-sideBar-background)}
.connector{display:grid;grid-template-columns:1fr 1fr;gap:6px;max-width:100%;margin:12px 0}
.grove{display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:6px;margin:8px 0}
.contact{appearance:none;display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-width:0;padding:8px 10px;text-align:left;border:1px solid var(--vscode-panel-border);border-radius:5px;color:var(--vscode-foreground);background:var(--vscode-editor-background);font:inherit;overflow-wrap:anywhere}
button.contact{cursor:pointer;border-left-width:4px}
.contact strong{font-size:13px}.contact small{color:var(--vscode-descriptionForeground)}.contact.power{border-style:dashed}
.contact[data-status="shared"]{border-left-color:var(--vscode-textLink-foreground)}
.contact[data-status="exposed"]{border-left-color:var(--vscode-editorWarning-foreground)}
.contact[data-status="reserved"]{border-left-color:var(--vscode-errorForeground)}
.contact[aria-pressed="true"],button.pin[aria-pressed="true"]{outline:2px solid var(--vscode-focusBorder);outline-offset:-1px;background:var(--vscode-list-activeSelectionBackground);color:var(--vscode-list-activeSelectionForeground)}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--vscode-focusBorder);outline-offset:2px}
button.pin{cursor:pointer;padding:5px 8px;border:1px solid var(--vscode-panel-border);border-radius:4px;color:var(--vscode-foreground);background:var(--vscode-editor-background);font:inherit;font-weight:600}
.badge{display:inline-block;border:1px solid var(--vscode-panel-border);padding:3px 8px;border-radius:20px;font-size:12px}
.badge[data-status="shared"]{color:var(--vscode-textLink-foreground)}.badge[data-status="reserved"]{color:var(--vscode-errorForeground)}.badge[data-status="exposed"]{color:var(--vscode-editorWarning-foreground)}
.details{display:grid;grid-template-columns:minmax(85px,28%) 1fr;gap:9px;margin:12px 0;font-size:13px}.details dt{color:var(--vscode-descriptionForeground)}.details dd{margin:0;overflow-wrap:anywhere}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;margin:12px 0}.controls label{flex:1;min-width:min(100%,130px);font-size:12px}
select,input[type="search"],input[type="text"]{display:block;width:100%;box-sizing:border-box;margin-top:5px;padding:7px;border:1px solid var(--vscode-input-border,var(--vscode-panel-border));background:var(--vscode-input-background);color:var(--vscode-input-foreground);font:inherit}
#assessment{padding:10px 12px;border-left:4px solid var(--vscode-editorWarning-foreground);background:var(--vscode-editor-background);margin-top:12px}
#assessment[data-state="conflict"]{border-left-color:var(--vscode-errorForeground)}
#assessment[data-state="shared-review"]{border-left-color:var(--vscode-textLink-foreground)}
.table-wrap{overflow:auto;max-height:420px}table{width:100%;border-collapse:collapse;min-width:560px}th,td{text-align:left;padding:8px;vertical-align:top;border-bottom:1px solid var(--vscode-panel-border);white-space:normal}th{position:sticky;top:0;background:var(--vscode-sideBar-background);z-index:1}
[hidden]{display:none!important}.sources{font-size:12px}.sources a{color:var(--vscode-textLink-foreground);overflow-wrap:anywhere}
`;

function status(tag: string, label: string): string {
  return (
    '<span class="badge" data-status="' +
    escape(tag) +
    '">' +
    escape(label) +
    '</span>'
  );
}
function contact(label: string, sub: string, gpio: number | null): string {
  const pin = advPins.find((p) => p.gpio === gpio);
  const inner =
    '<strong>' +
    escape(label) +
    '</strong><small>' +
    escape(sub) +
    '</small>' +
    (gpio === null
      ? '<small>Power / ground · not GPIO</small>'
      : '<small>GPIO' + gpio + '</small>');
  return pin
    ? '<button type="button" class="contact" data-status="' +
        pin.status +
        '" data-select-gpio="' +
        gpio +
        '" aria-pressed="false">' +
        inner +
        '</button>'
    : '<div class="contact power">' + inner + '</div>';
}
function connectorMap(): string {
  return Array.from({ length: 7 }, (_, i) =>
    [capBus[i * 2 + 1], capBus[i * 2]]
      .filter((c) => c !== undefined)
      .map((c) =>
        contact(
          c.label,
          'Contact ' + c.contact + ' · P3 ' + c.schematic,
          c.gpio,
        ),
      )
      .join(''),
  ).join('');
}
function groveMap(): string {
  return grove.map((c) => contact(c.label, c.contact, c.gpio)).join('');
}
function tableRows(): string {
  return advPins
    .map(
      (p) =>
        '<tr data-row-gpio="' +
        p.gpio +
        '"><td><button class="pin" type="button" data-select-gpio="' +
        p.gpio +
        '" aria-pressed="false">GPIO' +
        p.gpio +
        '</button></td><td>' +
        escape(p.signal) +
        '</td><td>' +
        status(p.status, statusLabels[p.status]) +
        '</td><td>' +
        escape(
          isExternal(p.gpio)
            ? 'External contact'
            : 'No documented external contact',
        ) +
        '</td><td>' +
        escape(firmwareLabels[p.firmware]) +
        '</td></tr>',
    )
    .join('');
}
function contactSummary(gpio: number): string {
  const cap = capBus
    .filter((c) => c.gpio === gpio)
    .map(
      (c) => 'Cap contact ' + c.contact + ' (schematic P3 ' + c.schematic + ')',
    );
  const g = grove
    .filter((c) => c.gpio === gpio)
    .map((c) => 'Grove ' + c.contact);
  return [...cap, ...g].join(', ') || 'No documented external contact';
}
function modelJson(): string {
  const model = {
    pins: advPins.map((p) => ({
      ...p,
      external: isExternal(p.gpio),
      contacts: contactSummary(p.gpio),
      search: [p.signal, p.group, p.notes].join(' ').toLowerCase(),
    })),
    statusLabels,
    firmwareLabels,
    assessmentLabels,
    assessments: Object.fromEntries(
      advPins.map((p) => [
        p.gpio,
        Object.fromEntries(
          Object.keys(roleLabels).map((role) => [
            role,
            assessAssignment(p.gpio, role as Role),
          ]),
        ),
      ]),
    ),
    addresses: Object.fromEntries(
      Array.from(
        { length: 112 },
        (_, i) => '0x' + (i + 8).toString(16).padStart(2, '0'),
      ).map((a) => [a, assessAddress(a)]),
    ),
    addressInvalid: assessAddress(''),
  };
  return JSON.stringify(model).replace(/</g, '\\u003c');
}
function choices(items: Record<string, string>): string {
  return Object.entries(items)
    .map(
      ([key, label]) =>
        '<option value="' + escape(key) + '">' + escape(label) + '</option>',
    )
    .join('');
}
export function pinMapHtml(nonce: string): string {
  return (
    '<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'nonce-' +
    escape(nonce) +
    '\'"><title>Cardputer ADV pin map</title><style>' +
    css +
    '</style></head><body>' +
    '<h1>Cardputer ADV pin map</h1><p class="muted">BasaltOS Studio · K132-Adv / Stamp-S3A / ESP32-S3FN8 · reference review 2026-12-31</p>' +
    '<p class="banner"><strong>Reference only · No device operation.</strong> 45 chip GPIO signals, 13 documented external GPIO contacts. Not a wiring recommendation. Check the actual board revision, voltage, direction, pin multiplexing and module schematic before connecting. Power contacts are not GPIO; do not hot-swap Cap modules.</p>' +
    '<div class="grid"><section class="card"><h2>External contacts</h2><p class="muted">Connector view from M5Stack product table: even contacts left, odd right. P3 refers to the distinct numbering in the schematic, not another GPIO. Labels name module functions, not guaranteed electrical directions.</p><div class="connector">' +
    connectorMap() +
    '</div><h3>HY2.0-4P Grove · PORT.CUSTOM</h3><div class="grove">' +
    groveMap() +
    '</div><p class="muted">GPIO0 BOOT is a button; EN reset and the power switch are not GPIO. Cap RESET label (GPIO3) is not EN.</p></section>' +
    '<section class="card"><h2><span id="selected-gpio">GPIO8</span> <span id="selected-status" class="badge"></span></h2><dl class="details"><dt>Signal</dt><dd id="selected-signal"></dd><dt>Exposure</dt><dd id="selected-exposure"></dd><dt>Firmware</dt><dd id="selected-firmware"></dd><dt>Evidence</dt><dd id="selected-notes"></dd><dt>Source</dt><dd id="selected-source"></dd></dl>' +
    '<h2>Conceptual assignment</h2><p class="muted">Select a documented GPIO and a proposed role. Sharing applies only to the same documented bus signal, not to independent functions. No allocation or hardware control occurs.</p><div class="controls"><label>Proposed role<select id="assignment">' +
    choices(roleLabels) +
    '</select></label><label id="address-control" hidden>7-bit I2C address (optional)<input id="address" type="text" maxlength="4" placeholder="0x34" autocomplete="off"></label></div><div id="assessment" role="status" aria-live="polite"><strong id="assessment-label"></strong><p id="assessment-text"></p></div></section></div>' +
    '<section class="card"><h2>GPIO catalog</h2><div class="controls"><label>Search GPIO or function<input id="search" type="search" placeholder="GPIO8, keyboard, audio"></label><label>Assignment state<select id="status-filter"><option value="all">All states</option>' +
    choices(statusLabels) +
    '</select></label><label>Exposure<select id="exposure-filter"><option value="all">All contacts</option><option value="external">External documented</option><option value="internal">No documented external contact</option></select></label></div><p id="result-count" aria-live="polite">45 / 45 GPIO signals</p><p id="empty" hidden>No matching GPIO. Numbers 22–25 are not ESP32-S3 GPIOs.</p><div class="table-wrap"><table><thead><tr><th>Chip GPIO</th><th>Signal</th><th>State</th><th>Exposure</th><th>Pinned firmware</th></tr></thead><tbody>' +
    tableRows() +
    '</tbody></table></div></section>' +
    '<section class="sources"><h2>Sources and revision</h2><p>Official <a href="' +
    sources.board +
    '">M5Stack Cardputer ADV</a> · <a href="' +
    sources.schematic +
    '">ADV v1.0 schematic, 2025-06-20</a> · <a href="' +
    sources.stamp +
    '">Stamp-S3A v0.3.3 schematic</a> · <a href="' +
    sources.chip +
    '">Espressif GPIO guidance</a> · <a href="' +
    sources.codec +
    '">M5Unified codec address</a>.</p><p><a href="' +
    sources.firmware +
    '">BasaltOS pinned develop cc6a3d3</a>: source observations only, not running-device detection. Audio, IR, IMU, IRQ and external module use are not asserted by that snapshot. Physical validation pending.</p></section>' +
    '<script nonce="' +
    escape(nonce) +
    '">const model=' +
    modelJson() +
    ';' +
    advPinMapScript +
    '</script></body></html>'
  );
}
