import type { BufferGeometry } from 'three';

export const keyPitch = 5.8;
export const rowPitch = 7.5;
export const keyCount = 56;
export function keyCenter(index: number) {
  return {
    x: ((index % 14) - 6.5) * keyPitch,
    y: -Math.floor(index / 14) * rowPitch,
  };
}
function keyAt(x: number, y: number): number | undefined {
  const col = Math.round(x / keyPitch + 6.5);
  const row = Math.round(-y / rowPitch);
  if (col < 0 || col >= 14 || row < 0 || row >= 4) return undefined;
  const index = row * 14 + col;
  const center = keyCenter(index);
  return Math.abs(x - center.x) <= 2.48 && Math.abs(y - center.y) <= 1.73
    ? index
    : undefined;
}

// Move the exposed cap vertices of one key only, retaining the authentic CAD
// vertices and restoring their exact positions when the pointer is released.
export function createKeyMotion(geometry: BufferGeometry) {
  const positions = geometry.getAttribute('position');
  const vertices: { index: number; z: number }[][] = Array.from(
    { length: keyCount },
    () => [],
  );
  const limit = Math.min(39168 * 3, positions.count);
  for (let i = 0; i < limit; i++) {
    const z = positions.getZ(i);
    if (z < 6.5) continue;
    const index = keyAt(positions.getX(i), positions.getY(i));
    if (index !== undefined) vertices[index]?.push({ index: i, z });
  }
  let active: number | undefined;
  function release() {
    if (active === undefined) return;
    for (const vertex of vertices[active] ?? [])
      positions.setZ(vertex.index, vertex.z);
    positions.needsUpdate = true;
    active = undefined;
  }
  return {
    press(index: number) {
      release();
      if (!Number.isInteger(index) || index < 0 || index >= keyCount) return;
      active = index;
      for (const vertex of vertices[index] ?? [])
        positions.setZ(vertex.index, vertex.z - 0.35);
      positions.needsUpdate = true;
    },
    release,
  };
}
