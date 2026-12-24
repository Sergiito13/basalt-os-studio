import { type ChildProcessByStdio, execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

export const baudRate = 115200;
const portPattern = /^COM[1-9][0-9]{0,3}$/;
export function isSerialPort(value: string): boolean {
  return portPattern.test(value);
}
export function portsFromOutput(output: string): string[] {
  return [
    ...new Set(
      output
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(isSerialPort),
    ),
  ].slice(0, 128);
}
const powerShell = join(
  process.env.SystemRoot ?? 'C:\\Windows',
  'System32',
  'WindowsPowerShell',
  'v1.0',
  'powershell.exe',
);
const args = ['-NoProfile', '-NonInteractive', '-NoLogo', '-Command'];
const enumerate = '[System.IO.Ports.SerialPort]::GetPortNames()';
const receive = `$ErrorActionPreference = 'Stop'
$port = $null
try {
  $port = [IO.Ports.SerialPort]::new($env:BASALT_STUDIO_COM, ${baudRate}, [IO.Ports.Parity]::None, 8, [IO.Ports.StopBits]::One)
  $port.DtrEnable = $false
  $port.RtsEnable = $false
  $port.Handshake = [IO.Ports.Handshake]::None
  $port.ReadTimeout = 200
  $port.Open()
  [Console]::Error.WriteLine('OPEN')
  $buffer = New-Object byte[] 4096
  $output = [Console]::OpenStandardOutput()
  while ($true) {
    try {
      $count = $port.Read($buffer, 0, $buffer.Length)
      if ($count -gt 0) { $output.Write($buffer, 0, $count); $output.Flush() }
    } catch [TimeoutException] {}
  }
} catch {
  [Console]::Error.WriteLine('FAILED')
  exit 1
} finally {
  if ($null -ne $port) { $port.Dispose() }
}`;
export type SerialChild = ChildProcessByStdio<null, Readable, Readable>;
export function listSerialPorts(): Promise<string[]> {
  if (process.platform !== 'win32')
    return Promise.reject(new Error('Unsupported platform'));
  return new Promise((resolve, reject) => {
    execFile(
      powerShell,
      [...args, enumerate],
      { windowsHide: true, timeout: 5000, maxBuffer: 16384 },
      (error, stdout) => {
        if (error) reject(new Error('Serial enumeration failed'));
        else resolve(portsFromOutput(stdout));
      },
    );
  });
}
export function openSerialPort(port: string): SerialChild {
  if (process.platform !== 'win32' || !isSerialPort(port))
    throw new Error('Unsupported serial port');
  return spawn(powerShell, [...args, receive], {
    env: { ...process.env, BASALT_STUDIO_COM: port },
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}
