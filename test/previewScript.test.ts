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

it('decodes genuine RGB565 color layout and sends only UI key/actions', () => {
  const messages = vi.fn();
  const image = { data: new Uint8ClampedArray(240 * 135 * 4) };
  const ctx = {
    clearRect: vi.fn(),
    createImageData: vi.fn(() => image),
    putImageData: vi.fn(),
  };
  const canvas = { ...button({}), focus: vi.fn(), getContext: () => ctx };
  const status = { textContent: '' };
  const start = button({ action: 'start' }),
    stop = button({ action: 'stop' }),
    restart = button({ action: 'restart' });
  const shift = button({ key: 'shift' }),
    fn = button({ key: 'fn' }),
    letter = button({ key: '97' }),
    down = button({ key: '131' });
  const controls = [start, stop, restart],
    keys = [shift, fn, letter, down];
  const elements = new Map<string, unknown>([
    ['lcd', canvas],
    ['status', status],
    ['shift', shift],
    ['fn', fn],
  ]);
  const windowListeners = new Map<string, (event: unknown) => void>();
  runInNewContext(previewScript, {
    acquireVsCodeApi: () => ({ postMessage: messages }),
    document: {
      getElementById: (id: string) => elements.get(id),
      querySelectorAll: (selector: string) =>
        selector === '[data-action]' ? controls : keys,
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
  start.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'start' });
  emit({ type: 'status', status: 'running' });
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
  shift.listeners.get('click')?.({});
  letter.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'key', code: 65 });
  down.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'key', code: 131 });
  restart.listeners.get('click')?.({});
  expect(messages).toHaveBeenCalledWith({ type: 'restart' });
  emit({ type: 'status', status: 'stopped' });
  expect(down.disabled).toBe(true);
  expect(ctx.clearRect).toHaveBeenCalled();
});
