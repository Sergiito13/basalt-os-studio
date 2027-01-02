import { appearances } from '../core/appearance';
import {
  capabilityLabels,
  capabilityStates,
  eventNames,
} from '../simulator/diagnostics';
import { energyStates } from '../simulator/energy';
import { suiteLimit } from '../simulator/regressionSuite';
import { storageResults, storageStates } from '../simulator/storage';
import { replayLimit, replayPresetSteps } from '../simulator/testReplay';

export const previewScript = `// The webview is entirely local. No DOM HTML sinks or external resources.
const api = acquireVsCodeApi();
const canvas = document.getElementById('lcd');
const context = canvas.getContext('2d');
const zoomCanvas = document.getElementById('zoom-lcd');
const zoomContext = zoomCanvas.getContext('2d');
const zoomSelector = document.getElementById('zoom');
const zoomPanel = document.getElementById('zoom-panel');
const zoomTitle = document.getElementById('zoom-title');
let zoom = '1';
function mirror() {
  if (zoom !== '1') zoomContext.drawImage(canvas,0,0);
}
function focusLCD() { const scene = document.getElementById('adv3d'); const host = document.getElementById('adv3d-host'); const active = scene && !scene.hidden && host?.dataset.ready === 'true' ? host.querySelector('canvas') : canvas; (zoom === '1' ? active : zoomCanvas)?.focus(); }
function setZoom(value, focus = false) {
  if (!['1','2','3','4'].includes(value)) value = '1';
  zoom = value; zoomSelector.value = value; zoomPanel.dataset.zoom = value;
  zoomPanel.hidden = value === '1';
  zoomTitle.textContent = 'Magnified LCD · '+value+'×';
  if (zoomPanel.hidden) zoomContext.clearRect(0,0,240,135); else mirror();
  if (focus) focusLCD();
}
zoomSelector.addEventListener('change', () => setZoom(zoomSelector.value, true));
document.getElementById('zoom-close').addEventListener('click', () => setZoom('1', true));
const status = document.getElementById('status');
const selector = document.getElementById('appearance');
const device = document.getElementById('device');
const caption = document.getElementById('skin-caption');
const skinNames = ${JSON.stringify(appearances)};
function appearance(value) {
  if (typeof value !== 'string' || !Object.hasOwn(skinNames,value)) return false;
  device.dataset.appearance = value; selector.value = value;
  const scene = document.getElementById('adv3d'); if (scene) scene.hidden = value !== 'adv';
  const toggle = document.getElementById('adv3d-toggle'); if (toggle) { toggle.hidden = value !== 'adv'; toggle.textContent = 'Flat view'; }
  caption.textContent = skinNames[value]+' - 240 x 135 px - Live simulator';
  return true;
}
selector.addEventListener('change', () => {
  if (appearance(selector.value)) api.postMessage({type:'appearance',appearance:selector.value});
});
document.getElementById('adv3d-toggle')?.addEventListener('click', () => { const scene = document.getElementById('adv3d'); const toggle = document.getElementById('adv3d-toggle'); if (!scene || !toggle) return; scene.hidden = !scene.hidden; toggle.textContent = scene.hidden ? '3D view' : 'Flat view'; });
const controls = [...document.querySelectorAll('[data-action]')];
const keys = [...document.querySelectorAll('[data-key]')];
let running = false, shift = false, fn = false, benchmarkMode = false, standbyRunning = false, storageFileMode = false, storageFileRunning = false;
function state(value) {
  running = value === 'running';
  const labels = {stopped:'Stopped - build the bridge, then Start',starting:'Starting...',running:'Running - isolated demo',stopping:'Stopping...',error:'Bridge unavailable or protocol error'};
  status.textContent = labels[value] || 'Unknown state';
  for (const button of controls) {
    const action = button.dataset.action;
    button.disabled = action.startsWith('start') ? value !== 'stopped' && value !== 'error'
      : action === 'cancelStandby' ? !standbyRunning || !running
      : action === 'cancelStorageFile' ? !storageFileRunning || !running
      : action === 'stop' ? value !== 'running' && value !== 'starting'
      : !running;
  }
  for (const button of keys) button.disabled = !running || benchmarkMode || button.dataset.key === 'unsupported';
  for (const button of controls) if (button.dataset.action.startsWith('visual')) button.disabled = true;
  if (!running) { context.clearRect(0,0,240,135); zoomContext.clearRect(0,0,240,135); shift = fn = false; modifiers(); }
}
function modifiers() {
  document.getElementById('shift').setAttribute('aria-pressed',String(shift));
  document.getElementById('fn').setAttribute('aria-pressed',String(fn));
}
function drawFrame(encoded, target) {
  if (!target || typeof encoded !== 'string' || encoded.length !== 86400) return;
  const context = target.getContext('2d');
  if (!context) return;
  let bytes;
  try { bytes = atob(encoded); } catch { state('error'); return; }
  if (bytes.length !== 64800) return;
  const image = context.createImageData(240,135);
  for (let i=0,j=0; i<bytes.length; i+=2,j+=4) {
    const color = bytes.charCodeAt(i) | bytes.charCodeAt(i+1) << 8;
    image.data[j] = Math.floor((color >> 11) *255/31);
    image.data[j+1] = Math.floor(((color>>5)&63)*255/63);
    image.data[j+2] = Math.floor((color&31)*255/31);
    image.data[j+3] = 255;
  }
  context.putImageData(image,0,0);
}
function draw(encoded) { if (running) { drawFrame(encoded,canvas); mirror(); } }
function send(code) {
  if (running && !benchmarkMode) api.postMessage({type:'key',code});
}
const fnKeys = {49:132,50:133,59:130,44:128,46:131,47:129,27:134};
const shifted = {49:33,50:64,51:35,52:36,53:37,54:94,55:38,56:42,57:40,48:41,45:95,61:43,91:123,93:125,92:124,59:58,39:34,44:60,46:62,47:63};
function modifiedCode(code) {
  if (fn && Object.hasOwn(fnKeys,code)) return fnKeys[code];
  if (!shift) return code;
  return code>=97 && code<=122 ? code-32 : shifted[code] ?? code;
}
for (const button of controls) button.addEventListener('click', () => {
  api.postMessage({type:button.dataset.action}); focusLCD();
});
for (const button of keys) button.addEventListener('click', () => {
  const value = button.dataset.key;
  if (!running || value === 'unsupported') return;
  if (value === 'shift') shift = !shift;
  else if (value === 'fn') fn = !fn;
  else {
    send(modifiedCode(Number(value)));
  }
  modifiers(); focusLCD();
});
const special = {Enter:13,Backspace:8,Tab:9,Escape:27,ArrowLeft:128,ArrowRight:129,ArrowUp:130,ArrowDown:131,F1:132,F2:133};
function keyDown(event) {
  if (!running || event.ctrlKey || event.metaKey || event.altKey || event.isComposing || (event.key === 'Tab' && event.shiftKey)) return;
  const code = special[event.key] ?? (event.key.length === 1 ? event.key.charCodeAt(0) : 0);
  if (!code || (code>126 && code<128) || code>134) return;
  event.preventDefault(); send(modifiedCode(code));
}
canvas.addEventListener('keydown', keyDown);
zoomCanvas.addEventListener('keydown', keyDown);
document.getElementById('adv3d-host')?.addEventListener('keydown', keyDown);
const diagnosticStatus = document.getElementById('diagnostic-status');
const diagnosticEvents = document.getElementById('diagnostic-events');
const diagnosticExport = document.getElementById('diagnostic-export');
const diagnosticButtons = [...document.querySelectorAll('[data-diagnostic]')];
const diagnosticNames = ${JSON.stringify(eventNames)};
const capabilityStatus = document.getElementById('capability-status');
const capabilityList = document.getElementById('capability-states');
const capabilityLabels = ${JSON.stringify(capabilityLabels)};
const capabilityStates = ${JSON.stringify(capabilityStates)};
function showCapabilities(snapshot) {
  if (!capabilityStatus || !capabilityList) return;
  const states = snapshot?.capabilities;
  capabilityStatus.textContent = states ? 'SIM — last observed by native core; Monitor samples live.' : 'Capabilities unavailable until the BSF6 bridge is running.';
  capabilityList.textContent = states ? capabilityLabels.map((label, index) => label + ': ' + capabilityStates[states[index]]).join('\\n') : '';
}
function showDiagnostics(snapshot) {
  benchmarkMode = !!snapshot?.performance;
  for (const button of keys) button.disabled = !running || benchmarkMode || button.dataset.key === 'unsupported';
  if (!diagnosticStatus || !diagnosticEvents || !diagnosticExport) return;
  const available = !!snapshot;
  for (const button of diagnosticButtons) button.disabled = !available || snapshot.bootStep !== 0 || !!snapshot.energy || !!snapshot.storage || !!snapshot.performance;
  diagnosticExport.disabled = !available;
  if (!available) {
    diagnosticStatus.textContent = 'Diagnostics unavailable; rebuild the host bridge for BSF2 support.';
    diagnosticEvents.textContent = '';
    return;
  }
  const enabled = (bit) => (snapshot.faults & bit) === 0;
  diagnosticStatus.textContent = (snapshot.bootStep ? 'Boot step '+snapshot.bootStep : 'Session ready')+
    ' | microSD: '+(enabled(1)?'SIM available':'SIM unavailable')+
    ' | keyboard: '+(enabled(2)?'SIM available':'SIM unavailable')+
    ' | LCD: '+(enabled(4)?'SIM available':'SIM unavailable')+
    ' | degraded mask: '+snapshot.degraded;
  diagnosticEvents.textContent = snapshot.events.map(event => '['+event.seconds+'s] '+diagnosticNames[event.code]).join('\\n')+
    '\\nOverwritten records: '+snapshot.overwritten;
}
for (const button of diagnosticButtons) button.addEventListener('click',()=>api.postMessage({type:'diagnostic',code:Number(button.dataset.diagnostic)}));
diagnosticExport?.addEventListener('click',()=>api.postMessage({type:'exportDiagnostics'}));
const hardwareStatus = document.getElementById('hardware-status');
const hardwareObservations = document.getElementById('hardware-observations');
const hardwareButtons = [...document.querySelectorAll('[data-hardware-key]')];
const steps = ['Off','Overview','Red','Green','Blue','White','Black','Direction keys','Results'];
const manualResults = ['Pending','SIM: confirmed','SIM: failed','Skipped / unavailable'];
function showHardware(snapshot) {
  if (!hardwareStatus || !hardwareObservations) return;
  const h = snapshot?.hardware;
  for (const button of hardwareButtons) {
    const role = button.dataset.hardwareRole;
    const active = h && h.step !== 0;
    const testing = h && h.step >= 2 && h.step <= 7;
    button.disabled = !h || (role === 'open' ? !h.ready || active :
      role === 'confirm' ? !(h.step >= 1 && h.step <= 6 || (h.step === 7 && h.keys === 15)) :
      role === 'cancel' ? !active :
      role === 'direction' ? h.step !== 7 : !testing);
  }
  if (!h) {
    hardwareStatus.textContent = 'Hardware lab not connected. Rebuild the BSF3 bridge and use Start hardware lab.';
    hardwareObservations.textContent = 'Battery unavailable; no physical measurements.';
    return;
  }
  hardwareStatus.textContent = 'SIM · '+steps[h.step]+' | RGB: '+manualResults[h.pixels]+' | keys: '+manualResults[h.keyboard]+' | observed: '+['Up','Down','Left','Right'].filter((_,i)=>h.keys & (1<<i)).join(', ');
  hardwareObservations.textContent = 'microSD: '+((snapshot.faults & 1)?'SIM unavailable':'SIM present')+' | keyboard: '+((snapshot.faults & 2)?'SIM unavailable':'SIM present')+' | LCD: '+((snapshot.faults & 4)?'SIM unavailable':'SIM present')+' | battery: unavailable (not measured)';
}
for (const button of hardwareButtons) button.addEventListener('click',()=>send(Number(button.dataset.hardwareKey)));
const energyButtons = [...document.querySelectorAll('[data-energy]')];
const energyNames = ${JSON.stringify(energyStates)};
function text(id, value) { const element = document.getElementById(id); if (element && element.textContent !== value) element.textContent = value; }
function showStandby(s) {
  standbyRunning = s?.status === 'running';
  for (const button of controls) if (button.dataset.action === 'cancelStandby') button.disabled = !standbyRunning || !running;
  const labels = {reference:'Reference menu frame recorded',selection:'Battery selection changed',dark:'Exact black framebuffer observed',idle:'Four inactive replies remained black',wake:'First wake key restored a different lit frame',resume:'Exact authenticated return; wake key consumed'};
  const failures = {bridge:'bridge unavailable or protocol failure',reference:'reference frame invalid',selection:'battery selection not confirmed',dark:'black framebuffer not observed',idle:'black framebuffer changed during idle replies',wake:'wake frame not confirmed',resume:'authenticated return did not match'};
  const valid = s && ['running','passed','failed','cancelled'].includes(s.status);
  text('standby-status', valid ? s.status+' | '+s.acknowledged+' / '+s.total+' requests acknowledged'+(failures[s.failure]?' - '+failures[s.failure]:'') : 'No standby test yet. Stop other simulator modes before starting.');
  const observations = valid && Array.isArray(s.observations) ? s.observations.slice(0,6) : [];
  text('standby-timeline',observations.length ? observations.map(entry=>'ACK '+entry.ack+' | '+(labels[entry.id] || 'Unknown observation')).join('\\n') : 'No observations yet.');
}
function energyFields(e) {
  const number = (value, unit='') => value == null ? 'N/D' : value + unit;
  text('energy-brightness', number(e?.brightness,'%'));
  text('energy-battery', e?.battery == null ? 'N/D' : 'SIM: '+ e.battery +'%');
  text('energy-transfer', e ? (e.transfers?'Yes (SIM)':'No (SIM)') : 'N/D');
  text('energy-deadline', number(e?.deadlineMs,' ms'));
  text('energy-wakes', number(e?.wakes));
  text('energy-wake-ms', number(e?.lastWakeMs,' ms'));
  text('energy-key-ms', number(e?.firstKeyMs,' ms'));
  text('energy-dwell', e ? e.dwellMs.map((ms,i)=>energyNames[i]+': '+ms+' ms').join('\\n') : 'N/D');
}
function showEnergy(snapshot, timeline) {
  const e = snapshot?.bootStep === 0 ? snapshot.energy : undefined;
  for (const button of energyButtons) {
    const code = Number(button.dataset.energy);
    button.disabled = !e || (code===141 && e.deadlineMs==null) || (code===142 && e.state===3) || (code===143 && e.state===0);
  }
  text('energy-status', e ? 'SIM: '+energyNames[e.state]+(e.low?' | Low battery':'')+(e.checkpointFailed?' | Checkpoint failed':'') : snapshot?.energy ? 'SIM: Booting...' : 'Energy lab not connected. Rebuild the BSF4 bridge.');
  energyFields(e);
  text('energy-timeline', e && Array.isArray(timeline) ? timeline.map(entry=>'['+entry.elapsedMs+' ms] '+energyNames[entry.state]+' | '+entry.brightness+'% LCD | battery '+(entry.battery==null?'N/D':entry.battery+'% SIM')+(entry.low?' | LOW':'')+(entry.checkpointFailed?' | CHECKPOINT FAILED':'')).join('\\n') : '');
}
for (const button of energyButtons) button.addEventListener('click',()=>api.postMessage({type:'energy',code:Number(button.dataset.energy)}));
const storageButtons = [...document.querySelectorAll('[data-storage]')];
const storageKeys = [...document.querySelectorAll('[data-storage-key]')];
const storageNames = ${JSON.stringify(storageStates)};
const storageResults = ${JSON.stringify(storageResults)};
function spaceLabel(value) {
  if (value == null) return 'N/D';
  const exact = value.toLocaleString('en-US')+' B';
  return value >= 1073741824 ? (value/1073741824).toFixed(2)+' GiB ('+exact+')' : exact;
}
function storageFields(s) {
  text('storage-provider', s ? 'SIM: '+storageNames[s.state] : 'N/D');
  text('storage-present', s ? (s.present?'SIM present':'SIM missing') : 'N/D');
  text('storage-manager', s?.active ? 'SIM: '+storageNames[s.managerState]+(s.confirming?' | Confirm eject':'')+(!s.allowed?' | Controls blocked':'') : 'N/D');
  text('storage-total', spaceLabel(s?.total));
  text('storage-free', spaceLabel(s?.free));
  text('storage-used', spaceLabel(s?.total == null || s.free == null ? null : s.total-s.free));
  text('storage-result', s?.active ? storageResults[s.result] : 'N/D');
  text('storage-faults', s ? [s.readFault?'Read':null,s.metadataFault?'Metadata':null,s.cleanupFault?'Cleanup':null].filter(Boolean).join(', ') || 'None' : 'N/D');
}
function showStorageFile(s) {
  const valid = s && ['running','passed','failed','cancelled'].includes(s.status);
  storageFileMode = !!valid && running;
  storageFileRunning = valid && s.status === 'running';
  for (const button of controls) if (button.dataset.action === 'cancelStorageFile') button.disabled = !storageFileRunning || !running;
  const labels = {baseline:'Baseline bytes observed',empty:'Create and initial read acknowledged',savedRead:'Saved read output changed',savedSpace:'Exact six-byte increase observed',writeFault:'Metadata failure observed before save attempt',failedSave:'Save attempt acknowledged under metadata fault',preserved:'Previous read output preserved',readFault:'Injected read fault changed output',readRecovered:'Read output restored',finalSpace:'Used bytes unchanged after failure and recovery'};
  const result = valid ? s.status+' | '+s.acknowledged+' / '+s.total+' requests acknowledged'+(s.usedDelta === 6?' | +6 B observed':'')+(s.failure?' | '+(labels[s.failure] || 'Bridge unavailable or protocol failure')+' not confirmed':'') : 'No file workflow yet. Stop other simulator modes before starting.';
  text('storage-file-status',result);
  const observations = valid && Array.isArray(s.observations) ? s.observations.slice(0,10) : [];
  text('storage-file-timeline',observations.length ? observations.map(entry=>'ACK '+entry.ack+' | '+(labels[entry.id] || 'Unknown observation')).join('\\n') : 'No observations yet.');
}
function showStorage(snapshot) {
  const s = snapshot?.bootStep === 0 ? snapshot.storage : undefined;
  for (const button of storageButtons) {
    const code = Number(button.dataset.storage);
    button.disabled = storageFileMode || !s || (code===151 && !s.present) || (code===152 && s.present) ||
      (code===153 && s.readFault) || (code===154 && !s.readFault) ||
      (code===155 && s.metadataFault) || (code===156 && !s.metadataFault) ||
      (code===157 && s.cleanupFault) || (code===158 && !s.cleanupFault);
  }
  for (const button of storageKeys) button.disabled = storageFileMode || !s?.active || (Number(button.dataset.storageKey)===13 && !s.allowed);
  text('storage-status', s ? (s.state===4 ? 'SIM: cleanup pending — do not remove' : s.state===3 ? 'SIM: ejected — simulated safe removal' : s.active ? 'SIM: native storage manager observed' : 'SIM: open Monitor, page 2, Fn+2/F2') : snapshot?.storage ? 'SIM: Booting...' : 'microSD lab not connected. Rebuild the BSF5 bridge.');
  storageFields(s);
}
for (const button of storageButtons) button.addEventListener('click',()=>api.postMessage({type:'storage',code:Number(button.dataset.storage)}));
for (const button of storageKeys) button.addEventListener('click',()=>send(Number(button.dataset.storageKey)));

function performanceReport(report) {
  if (!report) return '';
  const r = report.result;
  const stats = (d) => 'p50 '+d.p50.toFixed(3)+' | p95 '+d.p95.toFixed(3)+' | max '+d.max.toFixed(3)+' ms';
  return 'Binary SHA-256: '+report.build.slice(0,12)+' | '+r.workload+' | '+r.samples+' samples\\n'+
    'Keyboard roundtrip: '+stats(r.keyboardMs)+'\\nNative renderer: '+stats(r.nativeRenderMs)+'\\nNative dispatch & poll: '+stats(r.nativeDispatchMs)+
    '\\nResponse throughput: '+r.responsesPerSecond.toFixed(1)+' frames/s\\nBridge peak resident: '+(r.peakKiB == null?'N/D':(r.peakKiB/1024).toFixed(2)+' MiB');
}
function showPerformance(data) {
  text('performance-status', data.measuring ? 'Running fixed benchmark after boot. Keep this panel visible...' :
    data.latest ? 'Completed measurement, host only. Restart to repeat.' : 'No completed measurement. Start or restart BSF7.');
  text('performance-latest', data.latest ? 'LATEST\\n'+performanceReport(data.latest) : '');
  text('performance-previous', data.previous ? 'PREVIOUS\\n'+performanceReport(data.previous) : '');
}
document.getElementById('visual-clear')?.addEventListener('click',()=>api.postMessage({type:'visualClear'}));
function visualSnapshot(id, frame) {
  const view = document.getElementById(id);
  if (!view) return;
  if (frame) drawFrame(frame,view);
  else view.getContext('2d')?.clearRect(0,0,240,135);
}
function showVisual(data) {
  suiteCompareAvailable=!!data.baseline && data.allowed===true;
  showSuiteBuilder();
  visualSnapshot('visual-baseline',data.baseline);
  visualSnapshot('visual-current',data.current);
  visualSnapshot('visual-diff',data.result?.diff);
  text('visual-status', (data.result ? data.result.changed+' / 32400 changed pixels ('+(data.result.changed*100/32400).toFixed(2)+'%)' : data.baseline ? 'Baseline ready. Capture the matching screen.' : 'No baseline.') + (!data.allowed ? ' | Capture unavailable; wait for boot or start a fresh demo.' : ''));
  for (const button of controls) {
    if (button.dataset.action === 'visualBaseline') button.disabled = !running || !data.allowed;
    if (button.dataset.action === 'visualCurrent') button.disabled = !running || !data.allowed || !data.baseline;
  }
}
const replayVertical = document.getElementById('replay-vertical');
const replayHorizontal = document.getElementById('replay-horizontal');
const replayCancel = document.getElementById('replay-cancel');
replayVertical?.addEventListener('click',()=>api.postMessage({type:'replayVertical'}));
replayHorizontal?.addEventListener('click',()=>api.postMessage({type:'replayHorizontal'}));
replayCancel?.addEventListener('click',()=>api.postMessage({type:'cancelReplay'}));
const draftKeys = [...document.querySelectorAll('[data-replay-key]')];
const draftUndo = document.getElementById('replay-undo');
const draftClear = document.getElementById('replay-clear');
const draftSave = document.getElementById('replay-save');
const draftLoad = document.getElementById('replay-load');
const draftRun = document.getElementById('replay-run');
const directionLabels = {128:'Left',129:'Right',130:'Up',131:'Down'};
const maxDraftSteps = ${replayLimit};
let draftSteps = [], storedSteps = [], draftStored = false, draftStorage = false, draftSaving = false;
let replayReady = false, replayActive = false, suiteActive = false, suiteReady = false, suiteSubmitting = false;
function showDraft() {
  const locked = replayActive || suiteActive || suiteSubmitting || draftSaving;
  const empty = draftSteps.length === 0;
  for (const button of draftKeys) button.disabled = locked || draftSteps.length >= maxDraftSteps;
  if (draftUndo) draftUndo.disabled = locked || empty;
  if (draftClear) draftClear.disabled = locked || empty;
  if (draftSave) draftSave.disabled = locked || empty || !draftStorage;
  if (draftLoad) draftLoad.disabled = locked || !draftStored;
  if (draftRun) draftRun.disabled = locked || empty || !replayReady;
  text('replay-draft', draftSteps.length+' / '+maxDraftSteps+' steps\\n'+draftSteps.map((step,i)=>(i+1)+'. '+directionLabels[step]).join('  '));
  showSuiteBuilder();
}
for (const button of draftKeys) button.addEventListener('click',()=>{
  const key = Number(button.dataset.replayKey);
  if (!button.disabled && Object.hasOwn(directionLabels,key)) { draftSteps.push(key); showDraft(); }
});
draftUndo?.addEventListener('click',()=>{if (!draftUndo.disabled) {draftSteps.pop(); showDraft();}});
draftClear?.addEventListener('click',()=>{if (!draftClear.disabled) {draftSteps=[]; showDraft();}});
draftSave?.addEventListener('click',()=>{
  if (draftSave.disabled) return;
  draftSaving = true; showDraft();
  text('replay-storage-status','Saving route…');
  api.postMessage({type:'saveReplay',steps:draftSteps.slice()});
});
draftLoad?.addEventListener('click',()=>{
  if (!draftLoad.disabled) api.postMessage({type:'loadReplay'});
});
draftRun?.addEventListener('click',()=>{
  if (!draftRun.disabled) api.postMessage({type:'runReplay',steps:draftSteps.slice()});
});
function showSaved(data) {
  draftSteps = Array.isArray(data.steps) ? data.steps.slice() : [];
  storedSteps = draftSteps.slice();
  draftStored = draftSteps.length > 0;
  draftStorage = data.available === true;
  draftSaving = false;
  text('replay-storage-status', !draftStorage ? 'Local workspace storage unavailable.' : draftStored ? 'Saved route: '+draftSteps.length+' steps. Changes require Save route.' : 'No route saved.');
  showDraft();
}
function showReplay(replay) {
  const active = replay?.status === 'running';
  replayActive = active;
  replayReady = replay?.available === true;
  showDraft();
  if (replayVertical) replayVertical.disabled = !replay?.available || active || suiteActive || suiteSubmitting;
  if (replayHorizontal) replayHorizontal.disabled = !replay?.available || active || suiteActive || suiteSubmitting;
  if (replayCancel) replayCancel.disabled = !active;
  text('replay-status', replay?.total ? replay.status+' - '+replay.completed+'/'+replay.total+' acknowledged' :
    replay?.available ? 'Ready - open the launcher and choose a sequence.' : 'Start the normal RAM-only demo.');
}
const maxSuiteRoutes = ${suiteLimit};
const suiteLabels = {vertical:'Down / up',horizontal:'Right / left',draft:'Current draft',saved:'Saved route'};
const presetLengths = ${JSON.stringify({ vertical: replayPresetSteps('vertical').length, horizontal: replayPresetSteps('horizontal').length })};
const suiteAdds = Object.keys(suiteLabels).map(kind=>({kind,button:document.getElementById('suite-add-'+kind)}));
const suiteUndo = document.getElementById('suite-undo');
const suiteClear = document.getElementById('suite-clear');
const suiteRun = document.getElementById('suite-run');
const suiteCancel = document.getElementById('suite-cancel');
const suiteCompare = document.getElementById('suite-compare');
let suiteCompareAvailable=false;
let suiteQueue = [];
function sourceSteps(kind) {
  return kind === 'draft' ? draftSteps : kind === 'saved' ? storedSteps : undefined;
}
function showSuiteBuilder() {
  const locked = replayActive || suiteActive || suiteSubmitting || draftSaving;
  const empty = suiteQueue.length === 0;
  for (const {kind,button} of suiteAdds) {
    const source=sourceSteps(kind);
    if (button) button.disabled=locked || suiteQueue.length>=maxSuiteRoutes || (source!==undefined && source.length===0);
  }
  if (suiteUndo) suiteUndo.disabled=locked || empty;
  if (suiteClear) suiteClear.disabled=locked || empty;
  if (suiteRun) suiteRun.disabled=locked || empty || !suiteReady;
  if (suiteCancel) suiteCancel.disabled=!suiteActive;
  if (suiteCompare) {
    suiteCompare.disabled=locked || !suiteCompareAvailable;
    if (!locked && !suiteCompareAvailable) suiteCompare.checked=false;
  }
  text('suite-queue',suiteQueue.length+' / '+maxSuiteRoutes+' sequences\\n'+suiteQueue.map((route,i)=>(i+1)+'. '+suiteLabels[route.kind]+' - '+(route.steps?.length ?? presetLengths[route.kind])+' steps').join('\\n'));
}
for (const {kind,button} of suiteAdds) button?.addEventListener('click',()=>{
  if (button.disabled) return;
  const steps=sourceSteps(kind);
  suiteQueue.push(steps ? {kind,steps:steps.slice()} : {kind});
  showSuiteBuilder();
});
suiteUndo?.addEventListener('click',()=>{if (!suiteUndo.disabled) {suiteQueue.pop();showSuiteBuilder();}});
suiteClear?.addEventListener('click',()=>{if (!suiteClear.disabled) {suiteQueue=[];showSuiteBuilder();}});
suiteRun?.addEventListener('click',()=>{
  if (suiteRun.disabled) return;
  const compare=suiteCompare?.checked && !suiteCompare.disabled;
  suiteSubmitting=true;
  showReplay({available:false,status:'idle'});
  api.postMessage({type:'runSuite',routes:suiteQueue.map(route=>route.steps ? {...route,steps:route.steps.slice()} : {...route}),...(compare?{compare:true}:{})});
});
suiteCancel?.addEventListener('click',()=>{if (!suiteCancel.disabled) api.postMessage({type:'cancelSuite'});});
function showSuite(suite, comparison) {
  suiteSubmitting=false;
  suiteActive=suite?.status==='running';
  suiteReady=suite?.available===true;
  const rows=Array.isArray(suite?.rows) ? suite.rows.slice(0,maxSuiteRoutes) : [];
  const labels={diagnostics:' - diagnostics fault or degraded state',bridge:' - bridge ended or protocol failed'};
  text('suite-status',rows.length ? suite.status+' | '+rows.filter(row=>row.status==='acknowledged').length+'/'+rows.length+' sequences acknowledged'+(labels[suite.reason] || '') :
    suiteReady ? 'Ready - open the intended screen and run the suite.' : 'Start the normal RAM-only demo.');
  text('suite-results',rows.length ? rows.map((row,i)=>(i+1)+'. '+suiteLabels[row.kind]+' | '+row.status+' | '+row.completed+'/'+row.total+' acknowledged').join('\\n') : 'No execution yet.');
  text('suite-visual-status',comparison?.status==='compared' ? 'Visual at suite completion: '+comparison.changed+' / 32400 changed pixels. The visual lab may show newer captures.' : comparison?.status==='pending' ? 'Visual: waiting for the final acknowledged frame.' : comparison?.status==='unavailable' ? 'Visual: comparison unavailable (no usable final frame or baseline).' : 'Visual comparison not requested.');
}
window.addEventListener('message', ({data}) => {
  if (data?.type === 'visual') showVisual(data);
  if (data?.type === 'diagnostics') { showSuite(data.suite,data.suiteComparison); showReplay(data.replay); }
  if (data?.type === 'replaySaved') showSaved(data);
  if (data?.type === 'replaySaveFailed') {
    draftSaving = false;
    text('replay-storage-status','Could not save route. Draft retained.');
    showDraft();
  }
  if (data?.type === 'performance') showPerformance(data);
  if (data?.type === 'diagnostics') { showStandby(data.standby); showEnergy(data.snapshot,data.timeline); }
  if (data?.type === 'diagnostics') { showStorageFile(data.storageFile); showStorage(data.snapshot); }
  if (data?.type === 'diagnostics') showHardware(data.snapshot);
  if (data?.type === 'diagnostics') showCapabilities(data.snapshot);
  if (data?.type === 'diagnostics') showDiagnostics(data.snapshot);
  if (data?.type === 'appearance') appearance(data.appearance);
  if (data?.type === 'status') state(data.status);
  if (data?.type === 'frame') draw(data.frame);
});
appearance(selector.value);
state('stopped');
showDraft();
api.postMessage({type:'ready'});`;
