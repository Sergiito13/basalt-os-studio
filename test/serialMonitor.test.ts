import { afterEach, expect, it, vi } from 'vitest';

import { SerialMonitor } from '../src/serial/serialMonitor';

const mock = vi.hoisted(() => ({
  list: vi.fn<() => Promise<string[]>>(),
  connect: vi.fn<(port: string) => void>(),
  disconnect: vi.fn<() => void>(),
  trusted: true,
  remote: undefined as string | undefined,
  pick: vi.fn<() => Promise<string | undefined>>(),
  warning: vi.fn(),
  channel: { replace: vi.fn(), show: vi.fn(), dispose: vi.fn() },
  register: vi.fn(),
}));
vi.mock('vscode', () => ({
  get workspace() {
    return { isTrusted: mock.trusted };
  },
  get env() {
    return { remoteName: mock.remote };
  },
  window: {
    showQuickPick: mock.pick,
    showWarningMessage: mock.warning,
    createOutputChannel: () => mock.channel,
  },
  commands: { registerCommand: mock.register },
}));
vi.mock('../src/serial/serialTransport', () => ({
  baudRate: 115200,
  listSerialPorts: mock.list,
}));
vi.mock('../src/serial/serialSession', () => ({
  SerialSession: class {
    state = 'disconnected';
    constructor(
      private readonly status: () => void,
      private readonly render: (value: string) => void,
    ) {}
    connect(port: string): void {
      mock.connect(port);
      this.state = 'connected';
      this.status();
      this.render('demo output');
    }
    disconnect(): void {
      mock.disconnect();
      this.state = 'disconnected';
      this.status();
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
  await monitor.connect();
  expect(mock.list).not.toHaveBeenCalled();
  expect(mock.warning).toHaveBeenCalledTimes(2);
  monitor.dispose();
});
it('requires explicit valid selection, reports empty/error list, and enables read-only monitor', async () => {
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
  expect(mock.channel.show).toHaveBeenCalledWith(true);
  expect(mock.channel.replace).toHaveBeenLastCalledWith(
    expect.stringContaining('demo output'),
  );
  await monitor.connect();
  expect(mock.connect).toHaveBeenCalledTimes(1);
  monitor.disconnect();
  expect(monitor.status).toBe('Disconnected');
  monitor.dispose();
  expect(mock.channel.dispose).toHaveBeenCalledTimes(1);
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
  monitor.disconnect();
  resolvePick('COM3');
  await selection;
  expect(mock.connect).not.toHaveBeenCalled();
  monitor.dispose();
});
