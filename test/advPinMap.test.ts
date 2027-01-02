import { expect, it } from 'vitest';

import {
  advPins,
  assessAddress,
  assessAssignment,
  capBus,
  filterPins,
  grove,
  pinFor,
} from '../src/physical/advPinMap';

it('lists all 45 physical ESP32-S3 GPIO numbers without inventing 22–25', () => {
  expect(advPins).toHaveLength(45);
  expect(new Set(advPins.map((p) => p.gpio)).size).toBe(45);
  expect([22, 23, 24, 25].every((n) => pinFor(n) === undefined)).toBe(true);
  expect(
    [26, 27, 28, 29, 30, 31, 32].every((n) => pinFor(n)?.status === 'reserved'),
  ).toBe(true);
  expect(pinFor(45)?.status).toBe('reserved');
  expect(pinFor(48)?.status).toBe('unknown');
});
it('keeps external connector view numbering distinct from schematic P3 numbering and GPIO', () => {
  expect(capBus.map((c) => [c.contact, c.schematic, c.gpio])).toEqual([
    [1, 1, 3],
    [2, 14, null],
    [3, 2, 4],
    [4, 13, null],
    [5, 3, 6],
    [6, 12, null],
    [7, 4, 40],
    [8, 11, 8],
    [9, 5, 14],
    [10, 10, 9],
    [11, 6, 39],
    [12, 9, 13],
    [13, 7, 5],
    [14, 8, 15],
  ]);
  expect(grove.map((c) => [c.contact, c.gpio])).toEqual([
    ['Black', null],
    ['Red', null],
    ['Yellow', 2],
    ['White', 1],
  ]);
  expect(capBus.find((c) => c.contact === 2)?.label).toBe('5VIN');
  expect(capBus.find((c) => c.contact === 6)?.label).toBe('5VOUT');
});
it('separates GPIO assignments from firmware support and notes coupled power and strapping', () => {
  expect(pinFor(8)).toMatchObject({
    status: 'shared',
    role: 'i2c-sda',
    firmware: 'registered',
  });
  expect(pinFor(11)).toMatchObject({
    status: 'internal',
    firmware: 'documented',
  });
  expect(pinFor(38)?.notes).toContain('RGB');
  expect(pinFor(38)?.status).toBe('internal');
  expect(pinFor(10)?.firmware).toBe('conditional');
  expect(pinFor(41)?.firmware).toBe('conditional');
  expect(pinFor(42)?.firmware).toBe('conditional');
  expect(pinFor(43)?.firmware).toBe('conditional');
  expect(pinFor(46)?.strap).toBe(true);
  expect(pinFor(3)?.strap).toBe(true);
});
it('only treats matching I2C/SPI functions as conceptually shared, not free', () => {
  expect(assessAssignment(8, 'i2c-sda').state).toBe('shared-review');
  expect(assessAssignment(8, 'i2c-scl').state).toBe('conflict');
  expect(assessAssignment(8, 'dedicated').state).toBe('conflict');
  expect(assessAssignment(40, 'spi-sck').state).toBe('shared-review');
  expect(assessAssignment(14, 'spi-miso').state).toBe('conflict');
  expect(assessAssignment(12, 'spi-cs').state).toBe('conflict');
  expect(assessAssignment(5, 'spi-cs').state).toBe('review');
  expect(assessAssignment(38, 'dedicated').state).toBe('conflict');
  expect(assessAssignment(3, 'dedicated').state).toBe('conflict');
  expect(assessAssignment(1, 'i2c-scl').state).toBe('review');
  expect(assessAssignment(48, 'dedicated').state).toBe('unavailable');
  expect(assessAssignment(22, 'dedicated').state).toBe('unavailable');
});
it('flags documented internal I2C address collisions and refuses missing or reserved addresses', () => {
  for (const a of ['0x18', '0x34', '0x68', '0x69'])
    expect(assessAddress(a).state).toBe('conflict');
  for (const a of ['', '0x00', '0x78', 'not-a-number'])
    expect(assessAddress(a).state).toBe('review');
  expect(assessAddress('0x20').state).toBe('shared-review');
});
it('filters by exact GPIO, documented category, exposure and status without assuming a free pin', () => {
  expect(filterPins('GPIO12', 'all', 'all').map((p) => p.gpio)).toEqual([12]);
  expect(filterPins('keyboard', 'all', 'all').map((p) => p.gpio)).toEqual([
    8, 9, 11,
  ]);
  expect(filterPins('', 'shared', 'external').map((p) => p.gpio)).toEqual([
    8, 9, 14, 39, 40,
  ]);
  expect(filterPins('', 'unknown', 'external')).toEqual([]);
});
