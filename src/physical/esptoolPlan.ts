import { isSerialPort } from '../serial/serialTransport';
import { type FlashBoard, flashBytes, validBoard } from './flashWorkflow';

function values(output: string, pattern: RegExp): string[] {
  return [
    ...new Set(
      output
        .split(/\r?\n/)
        .map((line) => pattern.exec(line.trim())?.[1])
        .filter((v): v is string => v !== undefined),
    ),
  ];
}
function single(output: string, p: RegExp): string | undefined {
  const result = values(output, p);
  return result.length === 1 ? result[0] : undefined;
}
function matchingSecurityMac(security: string, mac: string): boolean {
  const reported = values(
    security,
    /^MAC:\s*((?:[a-f0-9]{2}:){5}[a-f0-9]{2})$/i,
  );
  return (
    reported.length === 0 ||
    (reported.length === 1 && reported[0]?.toLowerCase() === mac)
  );
}
function verifiedMac(security: string, mac: string | undefined): mac is string {
  return !!mac && matchingSecurityMac(security, mac);
}
/** Strict parsing of documented esptool v5 output. Unknown output fails closed. */
export function identityFromOutput(
  port: string,
  security: string,
  flash: string,
): FlashBoard | undefined {
  const flags = single(security, /^Flags: (0x[0-9a-f]{8})\s+\(0b[01]+\)$/i);
  if (
    !flags ||
    (Number(flags) & 0x7) !== 0 ||
    single(security, /^Chip ID: (\d+)$/) !== '9' ||
    single(security, /^Secure Boot: (Enabled|Disabled)$/) !== 'Disabled' ||
    single(security, /^Flash Encryption: (Enabled|Disabled)$/) !== 'Disabled' ||
    single(flash, /^Detected flash size: (\d+MB)$/) !== '8MB'
  )
    return;
  const mac = single(
    flash,
    /^MAC:\s*((?:[a-f0-9]{2}:){5}[a-f0-9]{2})$/i,
  )?.toLowerCase();
  if (!verifiedMac(security, mac)) return;
  const board: FlashBoard = { port, mac, chip: 'esp32s3', flashBytes };
  return validBoard(board) ? board : undefined;
}
type Operation =
  | { kind: 'security' | 'flash-id' }
  | { kind: 'read'; address: number; count: number; name: string }
  | { kind: 'write'; segments: readonly { address: number; name: string }[] };
function hex(n: number) {
  return '0x' + n.toString(16);
}
function baudFor(kind: Operation['kind']): string {
  return kind === 'read' || kind === 'write' ? '460800' : '115200';
}
export function commandFor(port: string, op: Operation): string[] {
  if (!isSerialPort(port)) throw new Error('Invalid serial port');
  const args = [
    '--chip',
    'esp32s3',
    '--port',
    port,
    '--baud',
    baudFor(op.kind),
    '--before',
    'default-reset',
    '--after',
    'no-reset',
  ];
  if (op.kind === 'security')
    return [...args, '--no-stub', 'get-security-info'];
  if (op.kind === 'flash-id') return [...args, 'flash-id'];
  if (op.kind === 'read') return readArguments(args, op);
  if (op.kind !== 'write') throw new Error('Unsupported command');
  const expected =
    op.segments.length === 1
      ? [[0, 'factory.bin']]
      : [
          [0, 'bootloader.bin'],
          [32768, 'partition-table.bin'],
          [65536, 'application.bin'],
        ];
  if (
    op.segments.length !== expected.length ||
    op.segments.some(
      (s, i) => s.address !== expected[i]?.[0] || s.name !== expected[i]?.[1],
    )
  )
    throw new Error('Unsupported layout');
  return [
    ...args,
    'write-flash',
    '--flash-mode',
    'keep',
    '--flash-freq',
    'keep',
    '--flash-size',
    'keep',
    ...op.segments.flatMap((s) => [hex(s.address), s.name]),
  ];
}

function readArguments(
  args: string[],
  op: Extract<Operation, { kind: 'read' }>,
): string[] {
  if (
    !Number.isSafeInteger(op.address) ||
    !Number.isSafeInteger(op.count) ||
    op.address < 0 ||
    op.count <= 0 ||
    op.address + op.count > flashBytes ||
    op.name !== 'read.bin'
  )
    throw new Error('Invalid read range');
  return [...args, 'read-flash', hex(op.address), hex(op.count), op.name];
}
