import { afterEach, expect, it, vi } from 'vitest';

import type {
  SerialQuery,
  SerialSnapshot,
  SerialView,
} from '../src/serial/serialAnalyzer';
import { SerialMonitor } from '../src/serial/serialMonitor';

const mock = vi.hoisted(() => ({
  list: vi.fn<() => Promise<string[]>>(),
  connect: vi.fn<(port: string) => void>(),
  disconnect: vi.fn<() => void>(),
  clear: vi.fn<() => void>(),
  trusted: true,
  remote: undefined as string | undefined,
  pick: vi.fn<() => Promise<string | undefined>>(),
  warning: vi.fn(),
  open: vi.fn(),
  refresh: vi.fn(),
  closePanel: vi.fn(),
  view: undefined as ((query: SerialQuery) => SerialView) | undefined,
  register: vi.fn(),
}));
vi.mock('vscode', () => ({
  get workspace() {
    return { isTrusted: mock.trusted };
  },
  get env() {
    return { remoteName: mock.remote };
  },
  window: { showQuickPick: mock.pick, showWarningMessage: mock.warning },
  commands: { registerCommand: mock.register },
}));
vi.mock('../src/serial/serialTransport', () => ({
  listSerialPorts: mock.list,
}));
vi.mock('../src/serial/serialSession', () => ({
  SerialSession: class {
    state = 'disconnected';
    get available() {
      return this.state === 'disconnected';
    }
    constructor(
      private readonly status: () => void,
      private readonly render: (snapshot: SerialSnapshot) => void,
    ) {}
    connect(port: string): void {
      mock.connect(port);
      this.state = 'connected';
      this.status();
      this.render({ text: 'INFO: demo mock output\n', truncated: false });
    }
    disconnect(): void {
      mock.disconnect();
      this.state = 'disconnected';
      this.status();
    }
    clearCapture(): void {
      mock.clear();
      this.render({ text: '', truncated: false });
    }
  },
}));
vi.mock('../src/views/serialAnalyzerPanel', () => ({
  SerialAnalyzerPanel: class {
    constructor(
      private readonly controls: {
        view: (query: SerialQuery) => SerialView;
        close: () => void;
      },
    ) {
      mock.view = controls.view;
    }
    open() {
      mock.open();
    }
    refresh() {
      mock.refresh();
    }
    dispose() {
      mock.closePanel();
      this.controls.close();
    }
  },
}));
const originalPlatform = Object.getOwnPropertyDescriptor(process, 'platform');
function platform(value: string): void {
  Object.defineProperty(process, 'platform', { configurable: true, value });
}
afterEach(() => {
  if (originalPlatform)
    Object.defineProperty(process, 'platform', originalPlatform);
  mock.trusted = true;
  mock.remote = undefined;
  mock.view = undefined;
  vi.resetAllMocks();
});
it('does not enumerate remote, unsupported or untrusted sessions', async () => {
  const monitor = new SerialMonitor(vi.fn());
  mock.trusted = false;
  await monitor.connect();
  mock.trusted = true;
  platform('linux');
  await monitor.connect();
  platform('win32');
  mock.remote = 'ssh-remote';
  monitor.openAnalyzer();
  monitor.startDemo();
  expect(mock.open).not.toHaveBeenCalled();
  await monitor.connect();
  expect(mock.list).not.toHaveBeenCalled();
  expect(mock.warning).toHaveBeenCalledTimes(2);
  monitor.dispose();
});
it('requires explicit valid selection, reports empty/error list, and opens an in-memory read-only analyzer', async () => {
  platform('win32');
  const changed = vi.fn();
  const monitor = new SerialMonitor(changed);
  mock.list
    .mockResolvedValueOnce([])
    .mockRejectedValueOnce(new Error('fixture'))
    .mockResolvedValue(['COM3']);
  await monitor.connect();
  await monitor.connect();
  expect(mock.warning).toHaveBeenCalledTimes(2);
  mock.pick
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce('COM99')
    .mockResolvedValue('COM3');
  await monitor.connect();
  await monitor.connect();
  expect(mock.connect).not.toHaveBeenCalled();
  await monitor.connect();
  expect(mock.connect).toHaveBeenCalledExactlyOnceWith('COM3');
  expect(changed).toHaveBeenCalled();
  expect(monitor.status).toBe('Connected (read-only)');
  expect(mock.open).toHaveBeenCalledTimes(1);
  expect(mock.view?.({ filter: 'all', search: '' })).toMatchObject({
    source: 'live',
    rows: [{ text: 'INFO: demo mock output', category: 'info' }],
  });
  await monitor.connect();
  expect(mock.connect).toHaveBeenCalledTimes(1);
  monitor.disconnect();
  expect(monitor.status).toBe('Disconnected');
  monitor.dispose();
  expect(mock.closePanel).toHaveBeenCalledTimes(1);
  expect(mock.clear).toHaveBeenCalled();
  expect(mock.view?.({ filter: 'all', search: '' })).toMatchObject({
    source: 'none',
    rows: [],
  });
});
it('demo needs no COM enumeration, clear and disconnect remove the synthetic view', () => {
  const monitor = new SerialMonitor(vi.fn());
  monitor.openAnalyzer();
  monitor.startDemo();
  expect(monitor.status).toContain('synthetic');
  expect(mock.list).not.toHaveBeenCalled();
  expect(mock.connect).not.toHaveBeenCalled();
  expect(mock.clear).toHaveBeenCalledTimes(1);
  expect(mock.view?.({ filter: 'error', search: '' })?.rows).toHaveLength(2);
  monitor.clear();
  expect(mock.view?.({ filter: 'all', search: '' })?.rows).toEqual([]);
  monitor.startDemo();
  monitor.disconnect();
  expect(monitor.status).toBe('Disconnected');
  monitor.dispose();
});
it('ignores a stale port list or picker after explicit disconnect', async () => {
  platform('win32');
  const monitor = new SerialMonitor(vi.fn());
  let resolveList: (value: string[]) => void = () => undefined;
  mock.list.mockReturnValueOnce(
    new Promise((resolve) => {
      resolveList = resolve;
    }),
  );
  const pending = monitor.connect();
  await monitor.connect();
  expect(mock.list).toHaveBeenCalledTimes(1);
  monitor.disconnect();
  resolveList(['COM3']);
  await pending;
  expect(mock.pick).not.toHaveBeenCalled();
  let resolvePick: (value: string) => void = () => undefined;
  mock.list.mockResolvedValue(['COM3']);
  mock.pick.mockReturnValueOnce(
    new Promise((resolve) => {
      resolvePick = resolve;
    }),
  );
  const selection = monitor.connect();
  await vi.waitFor(() => expect(mock.pick).toHaveBeenCalledTimes(1));
  monitor.workspaceChanged();
  resolvePick('COM3');
  await selection;
  expect(mock.connect).not.toHaveBeenCalled();
  monitor.dispose();
});
