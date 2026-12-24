import { afterEach, expect, it, vi } from 'vitest';

import { listSerialPorts, openSerialPort } from '../src/serial/serialTransport';

const child = vi.hoisted(() => ({
  execFile: vi.fn(),
  spawn:
    vi.fn<(command: string, args: string[], options: unknown) => unknown>(),
}));
vi.mock('node:child_process', () => child);
const descriptor = Object.getOwnPropertyDescriptor(process, 'platform');
function platform(value: string): void {
  Object.defineProperty(process, 'platform', { configurable: true, value });
}
afterEach(() => {
  if (descriptor) Object.defineProperty(process, 'platform', descriptor);
  vi.resetAllMocks();
});
it('blocks unsupported platforms and rejects invalid ports before launching any process', async () => {
  platform('linux');
  await expect(listSerialPorts()).rejects.toThrow('Unsupported platform');
  expect(() => openSerialPort('COM1')).toThrow('Unsupported serial port');
  platform('win32');
  expect(() => openSerialPort('COM1 & cmd')).toThrow('Unsupported serial port');
  expect(child.execFile).not.toHaveBeenCalled();
  expect(child.spawn).not.toHaveBeenCalled();
});
it('enumerates only COM names via fixed local program and returns a bounded failure', async () => {
  platform('win32');
  child.execFile.mockImplementationOnce(
    (
      _command: string,
      _args: string[],
      _options: unknown,
      callback: (error: Error | null, stdout: string) => void,
    ) => callback(null, 'COM2\nCOM2\nother'),
  );
  expect(await listSerialPorts()).toEqual(['COM2']);
  expect(child.execFile).toHaveBeenCalledWith(
    expect.stringMatching(/powershell\.exe$/i),
    [
      '-NoProfile',
      '-NonInteractive',
      '-NoLogo',
      '-Command',
      '[System.IO.Ports.SerialPort]::GetPortNames()',
    ],
    { windowsHide: true, timeout: 5000, maxBuffer: 16384 },
    expect.any(Function),
  );
  child.execFile.mockImplementationOnce(
    (
      _command: string,
      _args: string[],
      _options: unknown,
      callback: (error: Error | null, stdout: string) => void,
    ) => callback(new Error('fixture'), ''),
  );
  await expect(listSerialPorts()).rejects.toThrow('Serial enumeration failed');
});
it('opens only fixed receive-only transport, sanitised port in environment, no stdin', () => {
  platform('win32');
  openSerialPort('COM3');
  const call = child.spawn.mock.calls[0];
  expect(call?.[0]).toMatch(/powershell\.exe$/i);
  expect(call?.[1]).toEqual([
    '-NoProfile',
    '-NonInteractive',
    '-NoLogo',
    '-Command',
    expect.stringContaining('$port.Read('),
  ]);
  expect(call?.[1]?.[4]).not.toContain('$port.Write(');
  expect(call?.[2]).toMatchObject({
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { BASALT_STUDIO_COM: 'COM3' },
  });
});
