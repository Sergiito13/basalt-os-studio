import { Box3, Group } from 'three';
import { expect, it } from 'vitest';

import { addAdvInterior } from '../src/views/advInterior';

it('fills the CAD shell with passive, inset visual components only', () => {
  const root = new Group();
  addAdvInterior(root);
  const interior = root.getObjectByName('Illustrative interior (visual only)');
  expect(interior).toBeDefined();
  expect(root.children).toHaveLength(1);
  expect(
    interior?.getObjectByName('Main board laminate (illustrative)'),
  ).toBeDefined();
  expect(
    interior?.getObjectByName('Battery compartment (illustrative)'),
  ).toBeDefined();
  expect(interior?.getObjectByName('USB-C internal housing')).toBeDefined();
  expect(interior?.children.length).toBeGreaterThan(20);
  const bounds = new Box3().setFromObject(root);
  // None of the illustrative components may protrude past the manufacturer
  // assembly, which spans roughly X +-42 Y +-27 Z -9..10.6 millimeters.
  expect(bounds.min.x).toBeGreaterThan(-42);
  expect(bounds.max.x).toBeLessThan(42);
  expect(bounds.min.y).toBeGreaterThan(-27);
  expect(bounds.max.y).toBeLessThan(27);
  expect(bounds.min.z).toBeGreaterThan(-9);
  expect(bounds.max.z).toBeLessThan(10.6);
});
