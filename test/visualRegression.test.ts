import { expect, it } from 'vitest';

import {
  VisualRegression,
  compareFrames,
  isFrame,
} from '../src/simulator/visualRegression';

const pixels = 240 * 135;
const black = Buffer.alloc(pixels * 2).toString('base64');

it('computes exact RGB565 pixel changes and highlights both byte channels', () => {
  const next = Buffer.alloc(pixels * 2);
  next[0] = 1;
  next[3] = 128;
  const result = compareFrames(black, next.toString('base64'));
  expect(result.changed).toBe(2);
  const bytes = Buffer.from(result.diff, 'base64');
  expect(bytes.readUInt16LE(0)).toBe(0xfc60);
  expect(bytes.readUInt16LE(2)).toBe(0xfc60);
  expect(bytes.readUInt16LE(4)).toBe(0);
  expect(compareFrames(black, black).changed).toBe(0);
  expect(
    compareFrames(black, Buffer.alloc(pixels * 2, 255).toString('base64'))
      .changed,
  ).toBe(pixels);
});

it('rejects invalid and oversized frames and never compares different sizes', () => {
  for (const bad of [
    '',
    black + 'A',
    black.slice(1),
    '!' + black.slice(1),
    ' '.repeat(86400),
  ]) {
    expect(isFrame(bad)).toBe(false);
    expect(() => compareFrames(black, bad)).toThrow('Invalid');
  }
  expect(isFrame(black)).toBe(true);
});

it('retains only explicit snapshots across runs; blocks captures after text input', () => {
  const lab = new VisualRegression();
  lab.start('project-a');
  expect(lab.capture('current', black)).toBe(false);
  expect(lab.capture('baseline', black)).toBe(true);
  expect(lab.capture('current', black)).toBe(true);
  expect(lab.result?.changed).toBe(0);
  lab.input(128);
  expect(lab.allowed).toBe(true);
  lab.input(65);
  expect(lab.allowed).toBe(false);
  expect(lab.capture('current', black)).toBe(false);
  lab.start('project-a');
  expect(lab.capture('current', black)).toBe(true);
  lab.start('project-b');
  expect(lab.baseline).toBeUndefined();
  expect(lab.result).toBeUndefined();
  expect(lab.capture('baseline', 'bad')).toBe(false);
  lab.capture('baseline', black);
  lab.clearSnapshots();
  expect(lab.baseline).toBeUndefined();
  expect(lab.allowed).toBe(true);
  lab.clear();
  expect(lab.allowed).toBe(false);
});
