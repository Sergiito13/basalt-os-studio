import { expect, it, vi } from 'vitest';

import {
  type Appearance,
  AppearancePreference,
  appearances,
  defaultAppearance,
  isAppearance,
  normalizeAppearance,
} from '../src/core/appearance';

it('accepts only the four named skins and defaults unsupported preferences to ADV', () => {
  expect(Object.keys(appearances)).toEqual([
    'adv',
    'classic',
    'zero',
    'screen',
  ]);
  for (const value of Object.keys(appearances)) {
    expect(isAppearance(value)).toBe(true);
    expect(normalizeAppearance(value)).toBe(value);
  }
  for (const value of [
    undefined,
    null,
    99,
    {},
    'ADV',
    '__proto__',
    '<script>',
    'screen-only',
  ]) {
    expect(isAppearance(value)).toBe(false);
    expect(normalizeAppearance(value)).toBe(defaultAppearance);
  }
});

it('preserves ordered rapid changes, persists the last choice and avoids redundant writes', async () => {
  let saved: unknown;
  let release: () => void = () => {
    throw new Error('not initialized');
  };
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  const write = vi.fn(async (value: Appearance) => {
    if (value === 'zero') await gate;
    saved = value;
  });
  const appearance = new AppearancePreference(() => saved, write);
  expect(appearance.value).toBe('adv');
  const first = appearance.set('zero');
  const last = appearance.set('screen');
  expect(appearance.value).toBe('screen');
  await Promise.resolve();
  expect(write).toHaveBeenCalledTimes(1);
  release();
  await Promise.all([first, last]);
  expect(write.mock.calls.map(([value]) => value)).toEqual(['zero', 'screen']);
  await appearance.set('screen');
  expect(write).toHaveBeenCalledTimes(2);
  expect(new AppearancePreference(() => saved, write).value).toBe('screen');
});

it('keeps the active choice on persistence error and does not poison later writes', async () => {
  const write = vi
    .fn<(value: Appearance) => Promise<void>>()
    .mockRejectedValueOnce(new Error('storage'))
    .mockResolvedValueOnce(undefined);
  const preference = new AppearancePreference(() => 'corrupt', write);
  await expect(preference.set('classic')).rejects.toThrow('storage');
  expect(preference.value).toBe('classic');
  await preference.set('zero');
  expect(preference.value).toBe('zero');
  expect(write).toHaveBeenLastCalledWith('zero');
});
