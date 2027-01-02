import { expect, it } from 'vitest';

import { commandFor, identityFromOutput } from '../src/physical/esptoolPlan';
const identity =
  'Chip ID: 9\nFlags: 0x00000000 (0b0)\nSecure Boot: Disabled\nFlash Encryption: Disabled\n';
const flash = 'Detected flash size: 8MB\nMAC: 12:34:56:78:9a:bc\n';
it('requires explicit safe security state, correct chip, MAC and detected capacity', () => {
  expect(identityFromOutput('COM3', identity, flash)).toMatchObject({
    port: 'COM3',
    chip: 'esp32s3',
    flashBytes: 8388608,
    mac: '12:34:56:78:9a:bc',
  });
  for (const s of [
    identity.replace('0x00000000', '0x00000004'),
    identity.replace('Boot: Disabled', 'Boot: Enabled'),
    identity.replace('Chip ID: 9', 'Chip ID: 5'),
    identity.replace('Flash Encryption: Disabled', ''),
    identity + 'Secure Boot: Enabled\n',
    identity + 'MAC: 00:11:22:33:44:55\n',
  ])
    expect(identityFromOutput('COM3', s, flash)).toBeUndefined();
  expect(
    identityFromOutput('COM3', identity, flash.replace('8MB', '4MB')),
  ).toBeUndefined();
  expect(
    identityFromOutput('COM3', identity, flash + 'MAC: 00:11:22:33:44:55\n'),
  ).toBeUndefined();
});
it('builds explicit bounded argument arrays, never force or erase', () => {
  expect(commandFor('COM3', { kind: 'security' })).toContain('--no-stub');
  expect(
    commandFor('COM3', {
      kind: 'read',
      address: 0,
      count: 8388608,
      name: 'read.bin',
    }),
  ).toEqual(
    expect.arrayContaining(['read-flash', '0x0', '0x800000', 'read.bin']),
  );
  const args = commandFor('COM3', {
    kind: 'write',
    segments: [
      { address: 0, name: 'bootloader.bin' },
      { address: 32768, name: 'partition-table.bin' },
      { address: 65536, name: 'application.bin' },
    ],
  });
  expect(args).toContain('write-flash');
  expect(args).not.toContain('--force');
  expect(args).not.toContain('erase-flash');
  expect(args.filter((x) => x === 'keep')).toHaveLength(3);
  expect(() => commandFor('COM3 & bad', { kind: 'security' })).toThrow();
  expect(() =>
    commandFor('COM3', {
      kind: 'read',
      address: 0,
      count: 8388609,
      name: 'read.bin',
    }),
  ).toThrow();
  expect(() =>
    commandFor('COM3', {
      kind: 'read',
      address: 0,
      count: 8,
      name: '../unsafe.bin',
    }),
  ).toThrow();
});
