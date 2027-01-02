import { runInNewContext } from 'node:vm';

import { expect, it, vi } from 'vitest';

import { previewScript } from '../src/views/previewScript';

function button(dataset: Record<string, string>) {
  const listeners = new Map<string, (event: unknown) => void>();
  return {
    dataset,
    disabled: false,
    listeners,
    setAttribute: vi.fn(),
    addEventListener: (type: string, handler: (event: unknown) => void) =>
      listeners.set(type, handler),
  };
}

function trigger(
  element: ReturnType<typeof button>,
  event: string,
  value: unknown = {},
) {
  const handler = element.listeners.get(event);
  if (!handler) throw new Error(`Missing ${event} listener`);
  handler(value);
}

it('decodes genuine RGB565 color layout and sends only UI key/actions', () => {
  const messages = vi.fn();
  const image = { data: new Uint8ClampedArray(240 * 135 * 4) };
  const ctx = {
    clearRect: vi.fn(),
    createImageData: vi.fn(() => image),
    putImageData: vi.fn(),
  };
  const canvas = { ...button({}), focus: vi.fn(), getContext: () => ctx };
  const zoomCtx = { drawImage: vi.fn(), clearRect: vi.fn() };
  const zoomCanvas = {
    ...button({}),
    focus: vi.fn(),
    getContext: () => zoomCtx,
  };
  const zoomSelector = { ...button({}), value: '1' };
  const zoomPanel = { dataset: { zoom: '1' }, hidden: true };
  const zoomTitle = { textContent: '' };
  const zoomClose = button({});
  const status = { textContent: '' };
  const selector = { ...button({}), value: 'adv' },
    device = { dataset: { appearance: 'adv' } },
    caption = { textContent: '' };
  const start = button({ action: 'start' }),
    stop = button({ action: 'stop' }),
    restart = button({ action: 'restart' });
  const shift = button({ key: 'shift' }),
    fn = button({ key: 'fn' }),
    letter = button({ key: '97' }),
    down = button({ key: '131' });
  const one = button({ key: '49' });
  const fault = button({ diagnostic: '135' });
  const exportButton = button({});
  const diagnosticStatus = { textContent: '' };
  const diagnosticEvents = { textContent: '' };
  const hardwareStart = button({ action: 'startHardware' });
  const hardwareStatus = { textContent: '' },
    hardwareObservations = { textContent: '' };
  const openCheck = button({ hardwareKey: '132', hardwareRole: 'open' });
  const confirmCheck = button({ hardwareKey: '13', hardwareRole: 'confirm' });
  const skipCheck = button({ hardwareKey: '132', hardwareRole: 'skip' });
  const failCheck = button({ hardwareKey: '133', hardwareRole: 'fail' });
  const cancelCheck = button({ hardwareKey: '27', hardwareRole: 'cancel' });
  const dirCheck = button({ hardwareKey: '128', hardwareRole: 'direction' });
  const hardware = [
    openCheck,
    confirmCheck,
    skipCheck,
    failCheck,
    cancelCheck,
    dirCheck,
  ];
  const energyStart = button({ action: 'startEnergy' });
  const energyAdvance = button({ energy: '141' }),
    energyOff = button({ energy: '142' }),
    energyWake = button({ energy: '143' }),
    battery = button({ energy: '144' });
  const standbyStart = button({ action: 'startStandby' }),
    standbyCancel = button({ action: 'cancelStandby' });
  const standbyStatus = { textContent: '' },
    standbyTimeline = { textContent: '' };
  const energyStatus = { textContent: '' },
    energyBattery = { textContent: '' },
    energyDwell = { textContent: '' },
    energyTimeline = { textContent: '' },
    wakeMs = { textContent: '' };
  const storageStart = button({ action: 'startStorage' });
  const storageFileStart = button({ action: 'startStorageFile' }),
    storageFileCancel = button({ action: 'cancelStorageFile' });
  const storageFileStatus = { textContent: '' },
    storageFileTimeline = { textContent: '' };
  const recoveryStart = button({ action: 'startRecoveryInterrupted' });
  const perfStart = button({ action: 'startPerformance' });
  const perfStatus = { textContent: '' },
    perfLatest = { textContent: '' },
    perfPrevious = { textContent: '' };
  const capabilityStart = button({ action: 'startCapabilities' });
  const capabilityStatus = { textContent: '' },
    capabilityList = { textContent: '' };
  const storageCapacity = button({ storage: '150' }),
    storageRemove = button({ storage: '151' }),
    storageInsert = button({ storage: '152' }),
    storageOK = button({ storageKey: '13' });
  const storageStatus = { textContent: '' },
    storageTotal = { textContent: '' },
    storageUsed = { textContent: '' };
  const visualBaseline = button({ action: 'visualBaseline' });
  const visualCurrent = button({ action: 'visualCurrent' });
  const visualClear = button({});
  const visualStatus = { textContent: '' };
  const visualContext = {
    clearRect: vi.fn(),
    createImageData: vi.fn(() => ({
      data: new Uint8ClampedArray(240 * 135 * 4),
    })),
    putImageData: vi.fn(),
  };
  const visualCanvas = { getContext: () => visualContext };
  const controls = [
      visualBaseline,
      visualCurrent,
      start,
      stop,
      restart,
      hardwareStart,
      energyStart,
      standbyStart,
      standbyCancel,
      storageStart,
      storageFileStart,
      storageFileCancel,
      recoveryStart,
      capabilityStart,
      perfStart,
    ],
    keys = [shift, fn, letter, down, one];
  const replayVertical = button({}),
    replayHorizontal = button({}),
    replayCancel = button({});
  const replayStatus = { textContent: '' };
  const suiteVertical = button({}),
    suiteHorizontal = button({}),
    suiteDraft = button({}),
    suiteSaved = button({});
  const suiteUndo = button({}),
    suiteClear = button({}),
    suiteRun = button({}),
    suiteCancel = button({});
  const suiteQueue = { textContent: '' },
    suiteStatus = { textContent: '' },
    suiteResults = { textContent: '' };
  const suiteCompare = { ...button({}), checked: false },
    suiteVisualStatus = { textContent: '' };
  const draft = { textContent: '' };
  const addLeft = button({ replayKey: '128' }),
    addDown = button({ replayKey: '131' });
  const saveRoute = button({}),
    loadRoute = button({}),
    runRoute = button({}),
    undoRoute = button({}),
    clearRoute = button({});
  const elements = new Map<string, unknown>([
    ['visual-clear', visualClear],
    ['visual-status', visualStatus],
    ['visual-baseline', visualCanvas],
    ['visual-current', visualCanvas],
    ['visual-diff', visualCanvas],
    ['lcd', canvas],
    ['replay-vertical', replayVertical],
    ['replay-horizontal', replayHorizontal],
    ['replay-cancel', replayCancel],
    ['replay-status', replayStatus],
    ['suite-add-vertical', suiteVertical],
    ['suite-add-horizontal', suiteHorizontal],
    ['suite-add-draft', suiteDraft],
    ['suite-add-saved', suiteSaved],
    ['suite-undo', suiteUndo],
    ['suite-clear', suiteClear],
    ['suite-run', suiteRun],
    ['suite-cancel', suiteCancel],
    ['suite-queue', suiteQueue],
    ['suite-status', suiteStatus],
    ['suite-results', suiteResults],
    ['suite-compare', suiteCompare],
    ['suite-visual-status', suiteVisualStatus],
    ['replay-draft', draft],
    ['replay-save', saveRoute],
    ['replay-load', loadRoute],
    ['replay-run', runRoute],
    ['replay-undo', undoRoute],
    ['replay-clear', clearRoute],
    ['replay-storage-status', { textContent: '' }],
    ['zoom-lcd', zoomCanvas],
    ['zoom', zoomSelector],
    ['zoom-panel', zoomPanel],
    ['zoom-title', zoomTitle],
    ['zoom-close', zoomClose],
    ['status', status],
    ['diagnostic-status', diagnosticStatus],
    ['performance-status', perfStatus],
    ['performance-latest', perfLatest],
    ['performance-previous', perfPrevious],
    ['capability-status', capabilityStatus],
    ['capability-states', capabilityList],
    ['diagnostic-events', diagnosticEvents],
    ['diagnostic-export', exportButton],
    ['hardware-status', hardwareStatus],
    ['hardware-observations', hardwareObservations],
    ['energy-status', energyStatus],
    ['standby-status', standbyStatus],
    ['standby-timeline', standbyTimeline],
    ['storage-status', storageStatus],
    ['storage-file-status', storageFileStatus],
    ['storage-file-timeline', storageFileTimeline],
    ['storage-total', storageTotal],
    ['storage-used', storageUsed],
    ['energy-battery', energyBattery],
    ['energy-dwell', energyDwell],
    ['energy-timeline', energyTimeline],
    ['energy-wake-ms', wakeMs],
    ['appearance', selector],
    ['device', device],
    ['skin-caption', caption],
    ['shift', shift],
    ['fn', fn],
  ]);
  const windowListeners = new Map<string, (event: unknown) => void>();
  runInNewContext(previewScript, {
    acquireVsCodeApi: () => ({ postMessage: messages }),
    document: {
      getElementById: (id: string) => elements.get(id),
      querySelectorAll: (selector: string) =>
        selector === '[data-replay-key]'
          ? [addLeft, addDown]
          : selector === '[data-action]'
            ? controls
            : selector === '[data-key]'
              ? keys
              : selector === '[data-diagnostic]'
                ? [fault]
                : selector === '[data-hardware-key]'
                  ? hardware
                  : selector === '[data-energy]'
                    ? [energyAdvance, energyOff, energyWake, battery]
                    : selector === '[data-storage]'
                      ? [storageCapacity, storageRemove, storageInsert]
                      : selector === '[data-storage-key]'
                        ? [storageOK]
                        : [],
    },
    window: {
      addEventListener: (type: string, handler: (event: unknown) => void) =>
        windowListeners.set(type, handler),
    },
    atob,
  });
  const emit = (data: unknown) => windowListeners.get('message')?.({ data });
  expect(messages).toHaveBeenCalledWith({ type: 'ready' });
  expect(standbyStart.disabled).toBe(false);
  trigger(standbyStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startStandby' });
  emit({ type: 'status', status: 'running' });
  emit({
    type: 'diagnostics',
    standby: {
      status: 'running',
      acknowledged: 20,
      total: 32,
      observations: [{ id: 'dark', ack: 20 }],
    },
  });
  expect(standbyStatus.textContent).toContain('20 / 32');
  expect(standbyTimeline.textContent).toContain('black framebuffer');
  expect(standbyCancel.disabled).toBe(false);
  trigger(standbyCancel, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'cancelStandby' });
  emit({
    type: 'diagnostics',
    standby: {
      status: 'failed',
      failure: 'resume',
      acknowledged: 32,
      total: 32,
      observations: [],
    },
  });
  expect(standbyStatus.textContent).toContain('failed');
  expect(standbyStatus.textContent).toContain('authenticated return');
  expect(standbyCancel.disabled).toBe(true);
  emit({ type: 'diagnostics' });
  emit({ type: 'status', status: 'stopped' });
  emit({
    type: 'diagnostics',
    replay: { available: true, status: 'idle', completed: 0, total: 0 },
  });
  expect(replayVertical.disabled).toBe(false);
  expect(replayCancel.disabled).toBe(true);
  emit({ type: 'replaySaved', steps: [], available: true });
  trigger(addLeft, 'click');
  trigger(addDown, 'click');
  expect(draft.textContent).toContain('2 / 24');
  trigger(saveRoute, 'click');
  expect(messages).toHaveBeenLastCalledWith({
    type: 'saveReplay',
    steps: [128, 131],
  });
  expect(saveRoute.disabled).toBe(true);
  emit({ type: 'replaySaved', steps: [128, 131], available: true });
  trigger(undoRoute, 'click');
  trigger(runRoute, 'click');
  expect(messages).toHaveBeenLastCalledWith({
    type: 'runReplay',
    steps: [128],
  });
  trigger(loadRoute, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'loadReplay' });
  emit({ type: 'replaySaved', steps: [128, 131], available: true });
  trigger(clearRoute, 'click');
  expect(runRoute.disabled).toBe(true);
  for (let i = 0; i < 26; i++) trigger(addDown, 'click');
  expect(addDown.disabled).toBe(true);
  expect(draft.textContent).toContain('24 / 24');
  trigger(saveRoute, 'click');
  emit({ type: 'replaySaveFailed' });
  expect(draft.textContent).toContain('24 / 24');
  expect(saveRoute.disabled).toBe(false);
  trigger(clearRoute, 'click');
  trigger(replayVertical, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'replayVertical' });
  trigger(replayHorizontal, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'replayHorizontal' });
  emit({
    type: 'diagnostics',
    replay: { available: true, status: 'running', completed: 2, total: 6 },
  });
  expect(replayVertical.disabled).toBe(true);
  expect(replayHorizontal.disabled).toBe(true);
  expect(replayCancel.disabled).toBe(false);
  expect(replayStatus.textContent).toContain('2/6 acknowledged');
  trigger(replayCancel, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'cancelReplay' });
  emit({
    type: 'diagnostics',
    replay: { available: false, status: 'cancelled', completed: 2, total: 6 },
  });
  expect(replayCancel.disabled).toBe(true);

  expect(replayStatus.textContent).toContain('cancelled');
  emit({
    type: 'diagnostics',
    replay: { available: true, status: 'idle' },
    suite: { available: true, status: 'idle', rows: [] },
  });
  expect(suiteRun.disabled).toBe(true);
  emit({ type: 'replaySaved', steps: [128, 131], available: true });
  trigger(suiteSaved, 'click');
  trigger(undoRoute, 'click');
  trigger(suiteDraft, 'click');
  trigger(clearRoute, 'click');
  trigger(suiteVertical, 'click');
  expect(suiteQueue.textContent).toContain('3 / 6');
  trigger(suiteRun, 'click');
  expect(messages).toHaveBeenLastCalledWith({
    type: 'runSuite',
    routes: [
      { kind: 'saved', steps: [128, 131] },
      { kind: 'draft', steps: [128] },
      { kind: 'vertical' },
    ],
  });
  emit({
    type: 'diagnostics',
    replay: { available: false, status: 'idle' },
    suite: {
      available: false,
      status: 'running',
      rows: [
        { kind: 'saved', completed: 1, total: 2, status: 'running' },
        { kind: 'draft', completed: 0, total: 1, status: 'queued' },
      ],
    },
  });
  expect(suiteStatus.textContent).toContain('running');
  expect(suiteResults.textContent).toContain('1/2 acknowledged');
  expect(suiteCancel.disabled).toBe(false);
  expect(suiteVertical.disabled).toBe(true);
  expect(suiteRun.disabled).toBe(true);
  expect(replayVertical.disabled).toBe(true);
  expect(saveRoute.disabled).toBe(true);
  trigger(suiteCancel, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'cancelSuite' });
  emit({
    type: 'diagnostics',
    replay: { available: true, status: 'idle' },
    suite: {
      available: true,
      status: 'failed',
      reason: 'diagnostics',
      rows: [
        { kind: 'saved', completed: 1, total: 2, status: 'failed' },
        { kind: 'draft', completed: 0, total: 1, status: 'skipped' },
      ],
    },
  });
  expect(suiteStatus.textContent).toContain('failed');
  expect(suiteResults.textContent).toContain('skipped');
  expect(suiteCancel.disabled).toBe(true);
  Array.from({ length: 8 }, () => trigger(suiteHorizontal, 'click'));
  expect(suiteQueue.textContent).toContain('6 / 6');
  expect(suiteHorizontal.disabled).toBe(true);
  trigger(suiteUndo, 'click');
  expect(suiteHorizontal.disabled).toBe(false);
  trigger(suiteClear, 'click');
  expect(suiteRun.disabled).toBe(true);
  expect(suiteQueue.textContent).toContain('0 / 6');
  emit({
    type: 'visual',
    allowed: true,
    baseline: Buffer.alloc(64800).toString('base64'),
  });
  expect(visualContext.putImageData).toHaveBeenCalledTimes(1);
  visualContext.putImageData.mockClear();
  expect(suiteCompare.disabled).toBe(false);
  trigger(suiteVertical, 'click');
  suiteCompare.checked = true;
  trigger(suiteRun, 'click');
  expect(messages).toHaveBeenLastCalledWith({
    type: 'runSuite',
    routes: [{ kind: 'vertical' }],
    compare: true,
  });
  emit({
    type: 'diagnostics',
    replay: { available: true, status: 'idle' },
    suite: {
      available: true,
      status: 'completed',
      rows: [
        { kind: 'vertical', completed: 6, total: 6, status: 'acknowledged' },
      ],
    },
    suiteComparison: { status: 'compared', changed: 2 },
  });
  expect(suiteVisualStatus.textContent).toContain('2 / 32400');
  trigger(perfStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startPerformance' });
  const d = { p50: 1, p95: 2, max: 3 };
  const report = {
    build: '1234567890123456',
    result: {
      workload: 'menu-up-down-v1',
      samples: 20,
      keyboardMs: d,
      nativeRenderMs: d,
      nativeDispatchMs: d,
      responsesPerSecond: 55,
      peakKiB: null,
    },
  };
  emit({ type: 'performance', measuring: true });
  expect(perfStatus.textContent).toContain('Running fixed benchmark');
  emit({
    type: 'performance',
    measuring: false,
    latest: report,
    previous: report,
  });
  expect(perfLatest.textContent).toContain('Keyboard roundtrip: p50 1.000');
  expect(perfLatest.textContent).toContain('Bridge peak resident: N/D');
  expect(perfPrevious.textContent).toContain('PREVIOUS');

  expect(stop.disabled).toBe(true);
  expect(hardwareStart.disabled).toBe(false);
  expect(energyStart.disabled).toBe(false);
  expect(storageStart.disabled).toBe(false);
  trigger(storageStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startStorage' });
  expect(recoveryStart.disabled).toBe(false);
  trigger(recoveryStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({
    type: 'startRecoveryInterrupted',
  });
  expect(capabilityStart.disabled).toBe(false);
  trigger(capabilityStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startCapabilities' });
  trigger(energyStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startEnergy' });
  trigger(hardwareStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startHardware' });
  emit({ type: 'diagnostics' });
  expect(fault.disabled).toBe(true);
  expect(exportButton.disabled).toBe(true);
  expect(diagnosticStatus.textContent).toContain('Diagnostics unavailable');
  const snapshot = {
    bootStep: 2,
    faults: 0,
    degraded: 0,
    overwritten: 0,
    events: [],
  };
  emit({ type: 'diagnostics', snapshot });
  expect(fault.disabled).toBe(true);
  expect(diagnosticStatus.textContent).toContain('Boot step 2');
  emit({
    type: 'diagnostics',
    snapshot: { ...snapshot, bootStep: 0, capabilities: [3, 5, 4, 0, 6, 6, 6] },
  });
  expect(capabilityStatus.textContent).toContain('native core');
  expect(capabilityList.textContent).toContain('Keyboard: Failure observed');
  expect(capabilityList.textContent).toContain('microSD: Unavailable');
  expect(capabilityList.textContent).toContain('Battery: Not measured');
  expect(capabilityList.textContent).toContain('Audio: No driver');
  emit({ type: 'diagnostics' });
  expect(capabilityList.textContent).toBe('');
  emit({
    type: 'diagnostics',
    snapshot: {
      ...snapshot,
      bootStep: 0,
      faults: 5,
      degraded: 1,
      overwritten: 2,
      events: [{ seconds: 4, code: 23 }],
    },
  });
  expect(fault.disabled).toBe(false);
  expect(exportButton.disabled).toBe(false);
  expect(diagnosticStatus.textContent).toContain('LCD: SIM unavailable');
  expect(diagnosticEvents.textContent).toContain('[4s] Degraded SD');
  expect(diagnosticEvents.textContent).toContain('Overwritten records: 2');
  trigger(fault, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'diagnostic', code: 135 });
  trigger(exportButton, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'exportDiagnostics' });
  emit({ type: 'diagnostics' });
  expect(diagnosticEvents.textContent).toBe('');
  start.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'start' });
  emit({ type: 'status', status: 'running' });
  expect(visualBaseline.disabled).toBe(true);
  emit({ type: 'visual', allowed: true });
  expect(visualBaseline.disabled).toBe(false);
  expect(visualCurrent.disabled).toBe(true);
  trigger(visualBaseline, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'visualBaseline' });
  const raw = Buffer.alloc(64800).toString('base64');
  emit({
    type: 'visual',
    allowed: true,
    baseline: raw,
    current: raw,
    result: { changed: 324, diff: raw },
  });
  expect(visualContext.putImageData).toHaveBeenCalledTimes(3);
  expect(visualStatus.textContent).toContain(
    '324 / 32400 changed pixels (1.00%)',
  );
  expect(visualCurrent.disabled).toBe(false);
  trigger(visualCurrent, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'visualCurrent' });
  emit({ type: 'visual', allowed: false, baseline: raw });
  expect(visualCurrent.disabled).toBe(true);
  trigger(visualClear, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'visualClear' });
  expect(hardwareStart.disabled).toBe(true);
  const h = { step: 0, pixels: 0, keyboard: 0, keys: 0, ready: true };
  const show = (hardwareState: typeof h) =>
    emit({
      type: 'diagnostics',
      snapshot: { ...snapshot, bootStep: 0, hardware: hardwareState },
    });
  show(h);
  expect(openCheck.disabled).toBe(false);
  expect(confirmCheck.disabled).toBe(true);
  trigger(openCheck, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 132 });
  show({ ...h, step: 2 });
  expect(hardwareStatus.textContent).toContain('Red');
  expect(confirmCheck.disabled).toBe(false);
  expect(skipCheck.disabled).toBe(false);
  expect(failCheck.disabled).toBe(false);
  trigger(failCheck, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 133 });
  show({ ...h, step: 7, keys: 7, pixels: 2 });
  expect(confirmCheck.disabled).toBe(true);
  expect(dirCheck.disabled).toBe(false);
  trigger(dirCheck, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 128 });
  show({ ...h, step: 7, keys: 15, pixels: 2 });
  expect(confirmCheck.disabled).toBe(false);
  trigger(confirmCheck, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 13 });
  show({ ...h, step: 8, keys: 15, pixels: 2, keyboard: 1 });
  expect(hardwareStatus.textContent).toContain('SIM: failed');
  expect(hardwareObservations.textContent).toContain('battery: unavailable');
  expect(cancelCheck.disabled).toBe(false);
  trigger(cancelCheck, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 27 });
  emit({ type: 'diagnostics' });
  expect(cancelCheck.disabled).toBe(true);
  expect(stop.disabled).toBe(false);
  expect(energyAdvance.disabled).toBe(true);
  const energy = {
    state: 0,
    brightness: 100,
    battery: null,
    low: false,
    transfers: true,
    checkpointFailed: false,
    dwellMs: [0, 0, 0, 0],
    wakes: 0,
    lastWakeMs: null,
    firstKeyMs: null,
    elapsedMs: 0,
    deadlineMs: 30000,
  };
  emit({ type: 'diagnostics', snapshot: { ...snapshot, energy } });
  expect(energyStatus.textContent).toContain('Booting');
  expect(energyAdvance.disabled).toBe(true);
  emit({
    type: 'diagnostics',
    snapshot: { ...snapshot, bootStep: 0, energy },
    timeline: [energy],
  });
  expect(energyStatus.textContent).toBe('SIM: Active');
  expect(energyBattery.textContent).toBe('N/D');
  expect(energyDwell.textContent).toContain('Active: 0 ms');
  expect(energyAdvance.disabled).toBe(false);
  expect(energyWake.disabled).toBe(true);
  expect(fault.disabled).toBe(true);
  expect(energyTimeline.textContent).toContain('[0 ms] Active');
  trigger(energyAdvance, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'energy', code: 141 });
  const sleeping = {
    ...energy,
    state: 3,
    brightness: 0,
    battery: 5,
    low: true,
    transfers: false,
    deadlineMs: null,
    elapsedMs: 120000,
    dwellMs: [30000, 90000, 0, 0],
  };
  emit({
    type: 'diagnostics',
    snapshot: { ...snapshot, bootStep: 0, energy: sleeping },
    timeline: [energy, sleeping],
  });
  expect(energyStatus.textContent).toContain('Off / deep sleep | Low battery');
  expect(energyBattery.textContent).toBe('SIM: 5%');
  expect(energyAdvance.disabled).toBe(true);
  expect(energyOff.disabled).toBe(true);
  expect(energyWake.disabled).toBe(false);
  expect(energyTimeline.textContent).toContain('[120000 ms] Off / deep sleep');
  trigger(battery, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'energy', code: 144 });
  emit({
    type: 'diagnostics',
    snapshot: {
      ...snapshot,
      bootStep: 0,
      energy: { ...energy, lastWakeMs: 0, checkpointFailed: true },
    },
  });
  expect(wakeMs.textContent).toBe('0 ms');
  expect(energyStatus.textContent).toContain('Checkpoint failed');
  emit({ type: 'diagnostics' });
  expect(energyBattery.textContent).toBe('N/D');
  expect(energyTimeline.textContent).toBe('');
  const storage = {
    state: 1,
    managerState: 1,
    result: 0,
    present: true,
    readFault: false,
    metadataFault: false,
    cleanupFault: false,
    active: true,
    confirming: false,
    allowed: true,
    total: 64 * 1024 ** 3,
    free: 64 * 1024 ** 3 - 123,
  };
  emit({
    type: 'diagnostics',
    snapshot: { ...snapshot, bootStep: 0, storage },
  });
  expect(storageStatus.textContent).toContain('native storage manager');
  expect(storageTotal.textContent).toContain('64.00 GiB');
  expect(storageUsed.textContent).toBe('123 B');
  expect(storageRemove.disabled).toBe(false);
  expect(storageInsert.disabled).toBe(true);
  expect(storageOK.disabled).toBe(false);
  expect(fault.disabled).toBe(true);
  trigger(storageCapacity, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'storage', code: 150 });
  trigger(storageOK, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 13 });
  emit({ type: 'status', status: 'stopped' });
  expect(storageFileStart.disabled).toBe(false);
  trigger(storageFileStart, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'startStorageFile' });
  emit({ type: 'status', status: 'running' });
  emit({
    type: 'diagnostics',
    snapshot: { ...snapshot, bootStep: 0, storage },
    storageFile: {
      status: 'running',
      acknowledged: 25,
      total: 201,
      usedDelta: 6,
      observations: [{ id: 'savedSpace', ack: 25 }],
    },
  });
  expect(storageFileStatus.textContent).toContain('25 / 201');
  expect(storageFileStatus.textContent).toContain('+6 B');
  expect(storageFileTimeline.textContent).toContain('ACK 25');
  expect(storageFileCancel.disabled).toBe(false);
  expect(storageCapacity.disabled).toBe(true);
  expect(storageOK.disabled).toBe(true);
  trigger(storageFileCancel, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'cancelStorageFile' });
  emit({
    type: 'diagnostics',
    storageFile: {
      status: 'cancelled',
      acknowledged: 25,
      total: 201,
      observations: [],
    },
  });
  expect(storageFileCancel.disabled).toBe(true);
  emit({
    type: 'diagnostics',
    snapshot: {
      ...snapshot,
      bootStep: 0,
      storage: {
        ...storage,
        state: 4,
        managerState: 4,
        result: 8,
        cleanupFault: true,
        total: null,
        free: null,
      },
    },
  });
  expect(storageStatus.textContent).toContain('do not remove');
  expect(storageTotal.textContent).toBe('N/D');
  emit({ type: 'diagnostics' });
  expect(storageRemove.disabled).toBe(true);
  expect(storageOK.disabled).toBe(true);
  const bytes = Buffer.alloc(64800);
  bytes.writeUInt16LE(0xf800, 0);
  bytes.writeUInt16LE(0x07e0, 2);
  bytes.writeUInt16LE(0x001f, 4);
  emit({ type: 'frame', frame: bytes.toString('base64') });
  expect(Array.from(image.data.subarray(0, 12))).toEqual([
    255, 0, 0, 255, 0, 255, 0, 255, 0, 0, 255, 255,
  ]);
  expect(ctx.putImageData).toHaveBeenCalledWith(image, 0, 0);
  expect(zoomCtx.drawImage).not.toHaveBeenCalled();
  const messagesBeforeZoom = messages.mock.calls.length;
  for (const factor of ['2', '3', '4']) {
    zoomSelector.value = factor;
    trigger(zoomSelector, 'change');
    expect(zoomPanel.hidden).toBe(false);
    expect(zoomPanel.dataset.zoom).toBe(factor);
    expect(zoomCtx.drawImage).toHaveBeenLastCalledWith(canvas, 0, 0);
    expect(zoomCanvas.focus).toHaveBeenCalled();
  }
  expect(messages.mock.calls).toHaveLength(messagesBeforeZoom);
  const frames = zoomCtx.drawImage.mock.calls.length;
  emit({ type: 'frame', frame: bytes.toString('base64') });
  expect(zoomCtx.drawImage).toHaveBeenCalledTimes(frames + 1);
  const preventDefault = vi.fn();
  trigger(zoomCanvas, 'keydown', { key: 'ArrowDown', preventDefault });
  expect(preventDefault).toHaveBeenCalled();
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 131 });
  trigger(zoomClose, 'click');
  expect(zoomPanel.hidden).toBe(true);
  expect(zoomSelector.value).toBe('1');
  expect(canvas.focus).toHaveBeenCalled();
  expect(zoomCtx.clearRect).toHaveBeenCalled();
  zoomSelector.value = 'invalid';
  trigger(zoomSelector, 'change');
  expect(zoomPanel.hidden).toBe(true);
  const before = ctx.clearRect.mock.calls.length;
  const drawn = ctx.putImageData.mock.calls.length;
  const sent = messages.mock.calls.length;
  for (const skin of ['classic', 'zero', 'screen', 'adv']) {
    selector.value = skin;
    selector.listeners.get('change')?.({});
    expect(device.dataset.appearance).toBe(skin);
    expect(messages).toHaveBeenCalledWith({
      type: 'appearance',
      appearance: skin,
    });
    expect(stop.disabled).toBe(false);
    expect(down.disabled).toBe(false);
  }
  expect(messages.mock.calls.slice(sent)).toEqual(
    ['classic', 'zero', 'screen', 'adv'].map((appearance) => [
      { type: 'appearance', appearance },
    ]),
  );
  expect(ctx.clearRect).toHaveBeenCalledTimes(before);
  expect(ctx.putImageData).toHaveBeenCalledTimes(drawn);
  emit({ type: 'appearance', appearance: 'zero' });
  expect(selector.value).toBe('zero');
  expect(caption.textContent).toContain('Cardputer Zero');
  emit({ type: 'appearance', appearance: '__proto__' });
  expect(selector.value).toBe('zero');
  shift.listeners.get('click')?.({});
  letter.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'key', code: 65 });
  down.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'key', code: 131 });
  // Virtual Fn stays pressed across successive virtual and physical inputs.
  trigger(fn, 'click');
  expect(fn.setAttribute).toHaveBeenLastCalledWith('aria-pressed', 'true');
  trigger(one, 'click');
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 132 });
  trigger(canvas, 'keydown', { key: '1', preventDefault });
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 132 });
  trigger(fn, 'click');
  expect(fn.setAttribute).toHaveBeenLastCalledWith('aria-pressed', 'false');
  trigger(shift, 'click');
  expect(shift.setAttribute).toHaveBeenLastCalledWith('aria-pressed', 'false');
  trigger(canvas, 'keydown', { key: '1', preventDefault });
  expect(messages).toHaveBeenLastCalledWith({ type: 'key', code: 49 });
  restart.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'restart' });
  emit({ type: 'status', status: 'stopped' });
  expect(down.disabled).toBe(true);
  expect(ctx.clearRect).toHaveBeenCalled();
});
