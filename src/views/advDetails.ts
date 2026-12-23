import {
  BoxGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  TorusGeometry,
  Vector3,
} from 'three';

// Decorative geometry only: no electrical behavior or hardware access.
// Millimeter positions are located in the cavities of the official shell.
type Side = 'right' | 'left' | 'rear';
const metal = new MeshStandardMaterial({
  color: '#b8bec3',
  metalness: 0.45,
  roughness: 0.28,
});
const dark = new MeshStandardMaterial({ color: '#111318', roughness: 0.82 });
const ivory = new MeshStandardMaterial({ color: '#ece8df', roughness: 0.68 });
const contact = new MeshStandardMaterial({
  color: '#c4a568',
  metalness: 0.42,
  roughness: 0.4,
});

function box(
  parent: Group,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
  material: MeshStandardMaterial,
) {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}
function roundedPath(path: Path, w: number, h: number, r: number) {
  const x = -w / 2;
  const y = -h / 2;
  path.moveTo(x + r, y);
  path.lineTo(x + w - r, y);
  path.quadraticCurveTo(x + w, y, x + w, y + r);
  path.lineTo(x + w, y + h - r);
  path.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  path.lineTo(x + r, y + h);
  path.quadraticCurveTo(x, y + h, x, y + h - r);
  path.lineTo(x, y + r);
  path.quadraticCurveTo(x, y, x + r, y);
}
function rim(
  parent: Group,
  w: number,
  h: number,
  r: number,
  wall: number,
  material: MeshStandardMaterial,
) {
  const outer = new Shape();
  roundedPath(outer, w, h, r);
  const inner = new Path();
  roundedPath(inner, w - 2 * wall, h - 2 * wall, Math.max(r - wall, 0.08));
  outer.holes.push(inner);
  const mesh = new Mesh(
    new ExtrudeGeometry(outer, {
      depth: 0.65,
      bevelEnabled: false,
      curveSegments: 8,
    }),
    material,
  );
  mesh.position.z = -0.75;
  parent.add(mesh);
}
function mount(
  root: Group,
  name: string,
  side: Side,
  position: [number, number, number],
) {
  const group = new Group();
  group.name = name;
  group.position.set(...position);
  const horizontal =
    side === 'rear'
      ? new Vector3(-1, 0, 0)
      : new Vector3(0, side === 'right' ? 1 : -1, 0);
  const normal =
    side === 'rear'
      ? new Vector3(0, 1, 0)
      : new Vector3(side === 'right' ? 1 : -1, 0, 0);
  group.quaternion.setFromRotationMatrix(
    new Matrix4().makeBasis(horizontal, new Vector3(0, 0, 1), normal),
  );
  root.add(group);
  return group;
}
function usb(root: Group) {
  const port = mount(root, 'USB-C (visual)', 'right', [42.15, 17.1, 8.45]);
  rim(port, 8.4, 3.2, 1.45, 0.35, metal);
  box(port, 7.1, 2.05, 0.45, 0, 0, -1.05, dark);
  box(port, 5.6, 0.55, 0.6, 0, 0, -0.65, ivory);
}
function grove(root: Group) {
  const port = mount(root, 'Grove (visual)', 'left', [-42.04, 19.1, 2.55]);
  rim(port, 10.1, 5.6, 0.45, 0.55, ivory);
  box(port, 8.9, 4.3, 0.45, 0, 0, -1.25, dark);
  for (let i = 0; i < 4; i++)
    box(port, 0.55, 0.55, 1.2, (i - 1.5) * 2.0, -0.5, -0.72, contact);
}
function jack(root: Group) {
  const port = mount(
    root,
    'Audio jack (visual)',
    'right',
    [42.03, 14.8, -4.25],
  );
  const outer = new Mesh(new TorusGeometry(1.86, 0.32, 8, 24), dark);
  outer.position.z = -0.12;
  port.add(outer);
  const inner = new Mesh(new CylinderGeometry(1.6, 1.6, 0.45, 24), dark);
  inner.rotation.x = Math.PI / 2;
  inner.position.z = -0.65;
  port.add(inner);
  const ring = new Mesh(new TorusGeometry(1.38, 0.12, 6, 20), metal);
  ring.position.z = -0.55;
  port.add(ring);
}
function microsd(root: Group) {
  const port = mount(root, 'microSD (visual)', 'rear', [-12.75, 27.1, 0.55]);
  rim(port, 12.2, 1.95, 0.25, 0.2, metal);
  box(port, 11.6, 1.35, 0.6, 0, 0, -0.8, dark);
  box(port, 10.7, 0.22, 0.45, 0, 0.45, -0.5, metal);
}
function expansion(root: Group) {
  const port = mount(
    root,
    'Expansion receptacle (visual)',
    'rear',
    [0, 27.03, -3.55],
  );
  box(port, 18.5, 5.8, 0.65, 0, 0, -0.65, dark);
  const frame = new MeshStandardMaterial({ color: '#26282b', roughness: 0.9 });
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 7; col++) {
      const x = (col - 3) * 2.54;
      const y = (row - 0.5) * 2.3;
      box(port, 1.8, 1.8, 0.3, x, y, -0.26, frame);
      box(port, 1.15, 1.15, 0.25, x, y, -0.07, dark);
      box(port, 0.35, 0.6, 0.25, x, y, -0.06, contact);
    }
  }
}
function perforations(root: Group) {
  const speaker = mount(
    root,
    'Speaker grille (visual)',
    'right',
    [42.02, 17.1, 3.4],
  );
  for (let row = 0; row < 3; row++) {
    const count = row === 1 ? 5 : 4;
    for (let i = 0; i < count; i++) {
      const hole = new Mesh(new CylinderGeometry(0.38, 0.38, 0.08, 12), dark);
      hole.rotation.x = Math.PI / 2;
      hole.position.set((i - (count - 1) / 2) * 1.5, (row - 1) * 1.28, 0.035);
      speaker.add(hole);
    }
  }
}
function screws(root: Group) {
  const group = new Group();
  group.name = 'Face screws (visual)';
  root.add(group);
  for (const x of [-29.1, 12.8]) {
    const g = new Group();
    g.position.set(x, 8.3, 9.5);
    group.add(g);
    const screw = new Mesh(new CylinderGeometry(1.45, 1.45, 0.32, 24), metal);
    screw.rotation.x = Math.PI / 2;
    g.add(screw);
    box(g, 1.6, 0.33, 0.09, 0, 0, 0.2, dark);
    box(g, 0.33, 1.6, 0.09, 0, 0, 0.2, dark);
  }
}
// The rear edge of the bottom shell contains four dark recessed inserts and
// two brass collars; the two central holes align with the front fasteners.
// Coordinates were measured from the official underside cavities.
function bottomDisk(
  group: Group,
  radius: number,
  depth: number,
  z: number,
  material: MeshStandardMaterial,
) {
  const mesh = new Mesh(
    new CylinderGeometry(radius, radius, depth, 32),
    material,
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.z = z;
  group.add(mesh);
}
function bottomRing(
  group: Group,
  radius: number,
  thickness: number,
  z: number,
  material: MeshStandardMaterial,
) {
  const mesh = new Mesh(new TorusGeometry(radius, thickness, 10, 32), material);
  mesh.position.z = z;
  group.add(mesh);
}
function bottomPosition(root: Group, x: number, y: number) {
  const group = new Group();
  group.position.set(x, y, -9);
  root.add(group);
  return group;
}
export function addBottomDetails(root: Group) {
  const base = new Group();
  base.name = 'Base inserts and fasteners (visual)';
  root.add(base);
  const rubber = new MeshStandardMaterial({
    color: '#151617',
    roughness: 0.95,
  });
  const rimMaterial = new MeshStandardMaterial({
    color: '#343638',
    roughness: 0.8,
  });
  const brass = new MeshStandardMaterial({
    color: '#c3a86f',
    metalness: 0.68,
    roughness: 0.38,
  });
  for (const x of [-36, -19.5, 19.5, 36]) {
    const insert = bottomPosition(base, x, 22.5);
    bottomRing(insert, 2.45, 0.27, 0.18, rimMaterial);
    bottomDisk(insert, 2.35, 0.65, 1.05, rubber);
    bottomRing(insert, 1.9, 0.14, 0.78, dark);
  }
  for (const x of [-28.5, 28.5]) {
    const collar = bottomPosition(base, x, 22.5);
    bottomRing(collar, 1.04, 0.26, 0.3, brass);
    bottomDisk(collar, 0.8, 0.2, 0.65, dark);
  }
  for (const x of [-29.1, 12.8]) {
    const screw = bottomPosition(base, x, 8.3);
    bottomRing(screw, 1.7, 0.22, 0.17, rimMaterial);
    bottomDisk(screw, 1.37, 0.33, 0.35, metal);
    box(screw, 1.45, 0.27, 0.085, 0, 0, 0.15, dark);
    box(screw, 0.27, 1.45, 0.085, 0, 0, 0.15, dark);
  }
}

export function addAdvDetails(root: Group) {
  usb(root);
  grove(root);
  jack(root);
  microsd(root);
  expansion(root);
  perforations(root);
  screws(root);
  addBottomDetails(root);
}
