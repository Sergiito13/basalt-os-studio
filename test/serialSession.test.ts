import { spawn } from 'node:child_process';

import { expect, it, vi } from 'vitest';

import { MetricsStream } from '../src/serial/metrics';
import { serialLimit, SerialSession } from '../src/serial/serialSession';
import { isSerialPort, portsFromOutput } from '../src/serial/serialTransport';

const fake = (script: string) => () =>
  spawn(process.execPath, ['-e', script], {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
it('accepts only local COM port names and bounds explicit enumeration results', () => {
  expect(
    portsFromOutput('COM3\r\nCOM1\r\nCOM3\n../bad\nCOM0\nCOM1 & cmd'),
  ).toEqual(['COM3', 'COM1']);
  expect(
    portsFromOutput(
      Array.from({ length: 200 }, (_, i) => 'COM' + (i + 1)).join('\n'),
    ),
  ).toHaveLength(128);
  expect(isSerialPort('\\\\server\\pipe')).toBe(false);
});
it('receives UTF-8 data from a simulated transport, strips controls and disconnects', async () => {
  const status = vi.fn(),
    render = vi.fn();
  const launch = vi.fn(
    fake(
      "process.stderr.write('OP');setTimeout(()=>{process.stderr.write('EN\\n');process.stdout.write(Buffer.from([0xC3]));setTimeout(()=>{process.stdout.write(Buffer.from([0xA9,0x1B,0x07,0x0A]));process.stdout.write('x'.repeat(20000));},10)},10);setInterval(()=>{},1000)",
    ),
  );
  const session = new SerialSession(status, render, launch);
  try {
    session.connect('COM3');
    session.connect('COM4');
    expect(launch).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(session.state).toBe('connected'));
    await vi.waitFor(() =>
      expect(render).toHaveBeenCalledWith({
        text: 'x'.repeat(serialLimit),
        truncated: true,
      }),
    );
    expect(status).toHaveBeenCalledWith('connecting');
  } finally {
    session.disconnect();
  }
  await vi.waitFor(() => expect(session.state).toBe('disconnected'));
});
it('decodes split multibyte data and drops device control characters', async () => {
  const render = vi.fn();
  const session = new SerialSession(
    vi.fn(),
    render,
    fake(
      "process.stderr.write('OPEN\\n');process.stdout.write(Buffer.from([0xC3]));setTimeout(()=>process.stdout.write(Buffer.from([0xA9,0x1B,0x07,0x0A])),30);setInterval(()=>{},1000)",
    ),
  );
  try {
    session.connect('COM1');
    await vi.waitFor(() =>
      expect(render).toHaveBeenCalledWith({ text: 'é\n', truncated: false }),
    );
  } finally {
    session.disconnect();
  }
  await vi.waitFor(() => expect(session.state).toBe('disconnected'));
});
it('reports open or transport failure; rejects invalid input and permits reconnect', async () => {
  const launch = vi.fn(
    fake("process.stderr.write('FAILED\\n');process.exit(1)"),
  );
  const session = new SerialSession(vi.fn(), vi.fn(), launch);
  session.connect('COM0');
  expect(launch).not.toHaveBeenCalled();
  session.connect('COM1');
  await vi.waitFor(() => expect(session.state).toBe('error'));
  await vi.waitFor(() => {
    session.connect('COM1');
    expect(launch).toHaveBeenCalledTimes(2);
  });
  await vi.waitFor(() => expect(session.state).toBe('error'));
  session.disconnect();
});

it('clears only the retained RAM tail while connected and starts fresh on reconnect', async () => {
  const render = vi.fn();
  const launch = vi.fn(
    fake(
      "process.stderr.write('OPEN\\n');process.stdout.write('INFO: fixture\\n');setInterval(()=>{},1000)",
    ),
  );
  const session = new SerialSession(vi.fn(), render, launch);
  try {
    session.connect('COM2');
    await vi.waitFor(() =>
      expect(render).toHaveBeenCalledWith({
        text: 'INFO: fixture\n',
        truncated: false,
      }),
    );
    expect(session.available).toBe(false);
    session.clearCapture();
    expect(render).toHaveBeenLastCalledWith({ text: '', truncated: false });
    expect(session.state).toBe('connected');
    session.disconnect();
    await vi.waitFor(() => expect(session.available).toBe(true));
    session.connect('COM2');
    expect(render).toHaveBeenLastCalledWith({ text: '', truncated: false });
    await vi.waitFor(() => expect(launch).toHaveBeenCalledTimes(2));
  } finally {
    session.disconnect();
  }
  await vi.waitFor(() => expect(session.available).toBe(true));
});

it('observes structured bytes from the same simulated serial child, not a second connection', async () => {
  const received = vi.fn();
  const invalid = vi.fn();
  const parser = new MetricsStream(received, invalid);
  const sample =
    'BSM1 {"ms":2000,"heap":50000,"heapMin":40000,"tempDeciC":null,"batteryMv":null,"wifi":"idle","ble":"unavailable","tasks":[],"tasksComplete":false,"reset":"power_on"}\n';
  const launch = vi.fn(
    fake(
      "process.stderr.write('OPEN\\n');process.stdout.write(" +
        JSON.stringify(sample.slice(0, 20)) +
        ');setTimeout(()=>process.stdout.write(' +
        JSON.stringify(sample.slice(20)) +
        '),30);setInterval(()=>{},1000)',
    ),
  );
  const session = new SerialSession(vi.fn(), vi.fn(), launch, (data) =>
    parser.push(data),
  );
  try {
    session.connect('COM3');
    session.connect('COM4');
    await vi.waitFor(() => expect(received).toHaveBeenCalledOnce());
    expect(launch).toHaveBeenCalledOnce();
    expect(invalid).not.toHaveBeenCalled();
  } finally {
    session.disconnect();
  }
  await vi.waitFor(() => expect(session.state).toBe('disconnected'));
});
