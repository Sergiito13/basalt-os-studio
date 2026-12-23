import { readFileSync } from 'node:fs';

import { Group } from 'three';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { expect, it } from 'vitest';

import { addAdvDetails } from '../src/views/advDetails';
import { createKeyMotion, keyCenter } from '../src/views/advKeyMotion';

it('places passive connector models on the corresponding CAD faces', () => {
  const group = new Group();
  addAdvDetails(group);
  expect(group.children.map((child) => child.name)).toEqual([
    'USB-C (visual)',
    'Grove (visual)',
    'Audio jack (visual)',
    'microSD (visual)',
    'Expansion receptacle (visual)',
    'Speaker grille (visual)',
    'Face screws (visual)',
  ]);
  expect(group.getObjectByName('USB-C (visual)')?.position.x).toBeGreaterThan(
    42,
  );
  expect(group.getObjectByName('Grove (visual)')?.position.x).toBeLessThan(-42);
  const expansion = group.getObjectByName('Expansion receptacle (visual)');
  expect(expansion?.position.y).toBeGreaterThan(27);
  expect(expansion?.children).toHaveLength(43);
  expect(
    group.getObjectByName('Speaker grille (visual)')?.children,
  ).toHaveLength(13);
});

it('depresses and restores only the selected real CAD key cap', () => {
  const bytes = Uint8Array.from(readFileSync('media/cardputer-adv.stl')).buffer;
  const geometry = new STLLoader().parse(bytes);
  geometry.rotateZ(-Math.PI / 2);
  const positions = geometry.getAttribute('position');
  const before = Array.from(positions.array);
  const motion = createKeyMotion(geometry);
  const index = 28;
  const center = keyCenter(index);
  motion.press(index);
  const changed: number[] = [];
  for (let i = 0; i < positions.count; i++) {
    const old = before[i * 3 + 2];
    if (old !== undefined && positions.getZ(i) !== old) changed.push(i);
  }
  expect(changed.length).toBeGreaterThan(0);
  for (const i of changed) {
    expect(Math.abs(positions.getX(i) - center.x)).toBeLessThanOrEqual(2.48);
    expect(Math.abs(positions.getY(i) - center.y)).toBeLessThanOrEqual(1.73);
    expect(positions.getZ(i)).toBeCloseTo((before[i * 3 + 2] ?? 0) - 0.35, 4);
  }
  motion.release();
  expect(Array.from(positions.array)).toEqual(before);
  motion.press(-1);
  expect(Array.from(positions.array)).toEqual(before);
  geometry.dispose();
});
