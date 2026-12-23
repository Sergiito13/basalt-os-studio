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
  let transient: number | undefined;
  let held = new Set<number>();
  let visible = new Set<number>();
  function valid(index: number) {
    return Number.isInteger(index) && index >= 0 && index < keyCount;
  }
  function move(index: number, depth: number) {
    for (const vertex of vertices[index] ?? [])
      positions.setZ(vertex.index, vertex.z - depth);
  }
  function synchronize() {
    const desired = new Set(held);
    if (transient !== undefined) desired.add(transient);
    let changed = false;
    for (const index of visible) {
      if (desired.has(index)) continue;
      move(index, 0);
      changed = true;
    }
    for (const index of desired) {
      if (visible.has(index)) continue;
      move(index, 0.55);
      changed = true;
    }
    if (changed) positions.needsUpdate = true;
    visible = desired;
    return changed;
  }
  return {
    press(index: number) {
      transient = valid(index) ? index : undefined;
      return synchronize();
    },
    setLatched(indices: readonly number[]) {
      held = new Set(indices.filter(valid));
      return synchronize();
    },
    release() {
      transient = undefined;
      return synchronize();
    },
  };
}
