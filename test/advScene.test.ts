import { readFileSync } from 'node:fs';

import type * as ThreeModule from 'three';
import { afterEach, expect, it, vi } from 'vitest';

import { initialize } from '../src/views/advScene';

const renderer = vi.hoisted(() => ({
  shadowMap: { enabled: false, type: 0, autoUpdate: true, needsUpdate: false },
  render: vi.fn(),
  setSize: vi.fn(),
  setPixelRatio: vi.fn(),
  dispose: vi.fn(),
  domElement: {
    tabIndex: -1,
    setAttribute: vi.fn(),
    addEventListener: vi.fn(),
    focus: vi.fn(),
  },
}));
vi.mock('three', async (importOriginal) => {
  const original = await importOriginal<typeof ThreeModule>();
  return {
    ...original,
    WebGLRenderer: class {
      constructor() {
        return renderer;
      }
    },
  };
});
const controls = vi.hoisted(() => ({
  update: vi.fn(),
  dispose: vi.fn(),
  addEventListener: vi.fn(),
  target: { set: vi.fn() },
}));
vi.mock('three/addons/controls/OrbitControls.js', () => ({
  OrbitControls: class {
    constructor() {
      return controls;
    }
  },
}));

const bytes = Uint8Array.from(readFileSync('media/cardputer-adv.stl')).buffer;
function fixture() {
  const ctx = {
    scale: vi.fn(),
    translate: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    rotate: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    closePath: vi.fn(),
    stroke: vi.fn(),
    ellipse: vi.fn(),
  };
  const canvas = { width: 240, height: 135, getContext: vi.fn(() => ctx) };
  const keys = Array.from({ length: 56 }, (_, i) => ({
    dataset: { key: i === 13 ? '8' : i === 41 ? '13' : '97' },
    classList: {
      contains: (color: string) => ['orange', 'blue', 'green'][i] === color,
    },
    querySelector: () => ({ textContent: 'A' }),
    getAttribute: vi.fn(() => (i === 28 ? 'true' : 'false')),
    click: vi.fn(),
  }));
  const element = {
    dataset: { model: 'local:assembly', ready: '' },
    clientWidth: 760,
    clientHeight: 480,
    append: vi.fn(),
    closest: vi.fn(() => null),
  };
  const windowListeners = new Map<string, () => void>();
  const observer = { observe: vi.fn(), disconnect: vi.fn() };
  vi.stubGlobal('document', {
    querySelector: () => canvas,
    querySelectorAll: () => keys,
    createElement: () => ({ ...canvas }),
  });
  vi.stubGlobal('window', {
    devicePixelRatio: 3,
    addEventListener: (event: string, handler: () => void) =>
      windowListeners.set(event, handler),
  });
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor() {
        return observer;
      }
    },
  );
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(bytes) }),
    ),
  );
  return { element, keys, ctx, windowListeners, observer };
}
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it('loads the real assembled CAD, creates a bounded renderer and disposes resources', async () => {
  const f = fixture();
  // Browser boundary uses a structural fixture; it is not a real WebGL context.
  const host = Object.assign(new EventTarget(), f.element);
  await initialize(host as unknown as HTMLElement);
  expect(f.element.dataset.ready).toBe('true');
  expect(f.element.append).toHaveBeenCalledWith(renderer.domElement);
  expect(renderer.setPixelRatio).toHaveBeenCalledWith(2);
  expect(renderer.setSize).toHaveBeenCalledWith(760, 480, false);
  expect(renderer.render).toHaveBeenCalled();
  expect(f.ctx.fillText).toHaveBeenCalled();
  expect(f.ctx.arc).toHaveBeenCalled();
  expect(f.ctx.fillText).toHaveBeenCalledWith('CARD', 256, 123, 463);
  expect(f.ctx.fillText).toHaveBeenCalledWith('COMPUTER', 256, 203, 462);
  expect(f.ctx.fillText).toHaveBeenCalledWith('S3', 250, 51, 117);
  expect(f.ctx.fillText).toHaveBeenCalledWith('FCC', 107, 301, 101);
  expect(f.ctx.fillText).toHaveBeenCalledWith('USB', 141, 351, 118);
  f.windowListeners.get('message')?.();
  expect(f.keys[28]?.getAttribute).toHaveBeenCalledWith('aria-pressed');
  f.windowListeners.get('pagehide')?.();
  expect(f.observer.disconnect).toHaveBeenCalled();
  expect(controls.dispose).toHaveBeenCalled();
  expect(renderer.dispose).toHaveBeenCalled();
});

it('refuses truncated model data before constructing a 3D view', async () => {
  const f = fixture();
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)),
      }),
    ),
  );
  const host = Object.assign(new EventTarget(), f.element);
  await expect(initialize(host as unknown as HTMLElement)).rejects.toThrow(
    'Unexpected assembly size',
  );
  expect(f.element.append).not.toHaveBeenCalled();
});
