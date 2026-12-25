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
  const controls = [start, stop, restart, hardwareStart],
    keys = [shift, fn, letter, down, one];
  const elements = new Map<string, unknown>([
    ['lcd', canvas],
    ['zoom-lcd', zoomCanvas],
    ['zoom', zoomSelector],
    ['zoom-panel', zoomPanel],
    ['zoom-title', zoomTitle],
    ['zoom-close', zoomClose],
    ['status', status],
    ['diagnostic-status', diagnosticStatus],
    ['diagnostic-events', diagnosticEvents],
    ['diagnostic-export', exportButton],
    ['hardware-status', hardwareStatus],
    ['hardware-observations', hardwareObservations],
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
        selector === '[data-action]'
          ? controls
          : selector === '[data-key]'
            ? keys
            : selector === '[data-diagnostic]'
              ? [fault]
              : selector === '[data-hardware-key]'
                ? hardware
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
  expect(stop.disabled).toBe(true);
  expect(hardwareStart.disabled).toBe(false);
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
