import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
} from 'three';

// Decorative internal volume, not the manufacturer's PCB layout, schematic,
// battery design or an electrical simulation. All parts stay inside the shell.
type Triple = readonly [number, number, number];
const mask = new MeshStandardMaterial({ color: '#264c36', roughness: 0.64 });
const laminate = new MeshStandardMaterial({ color: '#79734b', roughness: 0.8 });
const polymer = new MeshStandardMaterial({ color: '#252729', roughness: 0.94 });
const black = new MeshStandardMaterial({ color: '#111617', roughness: 0.78 });
const nickel = new MeshStandardMaterial({
  color: '#aeb6ba',
  metalness: 0.38,
  roughness: 0.44,
});
const pads = new MeshStandardMaterial({
  color: '#bda36e',
  metalness: 0.33,
  roughness: 0.4,
});

function block(
  root: Group,
  name: string,
  size: Triple,
  center: Triple,
  material: MeshStandardMaterial | MeshStandardMaterial[],
) {
  const mesh = new Mesh(new BoxGeometry(...size), material);
  mesh.name = name;
  mesh.position.set(...center);
  root.add(mesh);
  return mesh;
}
function addBoard(root: Group) {
  // Inset at the join between the two CAD solids so the seam shows a real
  // layered interior rather than the background through the case.
  block(
    root,
    'Recessed inner case liner',
    [81.0, 50.8, 0.65],
    [0, 0, -0.65],
    polymer,
  );
  block(
    root,
    'Main board laminate (illustrative)',
    [80.8, 50.2, 0.96],
    [0, 0, 0.15],
    [laminate, laminate, laminate, laminate, mask, mask],
  );
  block(root, 'Board underside mask', [80.5, 49.9, 0.12], [0, 0, -0.39], mask);
}
function addBatteryVolume(root: Group) {
  block(
    root,
    'Battery compartment (illustrative)',
    [69.2, 42.8, 0.35],
    [0, -0.8, -7.3],
    polymer,
  );
  block(
    root,
    'Pack enclosure foil (illustrative)',
    [67.8, 41.4, 4.65],
    [0, -0.8, -4.4],
    nickel,
  );
  // A thin dark insulating sheet sits between the board and battery volume.
  block(root, 'Insulating sheet', [70, 43.4, 0.25], [0, -0.8, -1.62], black);
}
function addPortSupports(root: Group) {
  // These are recessed backing volumes behind the visible connector props.
  // Their positions represent silhouettes only, not wiring or pin assignments.
  block(
    root,
    'USB-C internal housing',
    [4.1, 8.5, 2.8],
    [38.5, 17.1, 7.55],
    nickel,
  );
  block(
    root,
    'Grove internal housing',
    [3.1, 10.1, 4.6],
    [-38.4, 19.1, 2.4],
    polymer,
  );
  block(root, 'microSD carrier', [13, 3.2, 2.0], [-12.75, 23.8, 0.7], nickel);
  block(
    root,
    'Audio socket backing',
    [4.7, 5.3, 5.0],
    [38.1, 14.8, -4.15],
    black,
  );
  block(
    root,
    'Expansion socket backing',
    [18.5, 4.2, 5.7],
    [0, 23.7, -3.55],
    polymer,
  );
  block(
    root,
    'Switch and button backing',
    [29.5, 2.2, 2.8],
    [15.5, 24.0, 3.4],
    black,
  );
}
function addBoardSurface(root: Group) {
  // Low-poly visual component silhouettes behind the shell openings.
  block(
    root,
    'Module carrier (illustrative)',
    [21, 14, 1.15],
    [27.8, 16.4, 5.2],
    mask,
  );
  block(
    root,
    'Screen backing (illustrative)',
    [29, 17, 0.85],
    [-8.8, 17.1, 5.9],
    black,
  );
  block(
    root,
    'Keyboard carrier (illustrative)',
    [77.8, 25.6, 0.75],
    [0, -11.2, 3.0],
    mask,
  );
  for (const [x, y] of [
    [-25, 16],
    [-4, 8],
    [17, 17],
    [30, 8],
  ] as const) {
    block(
      root,
      'Generic package silhouette',
      [3.4, 3.0, 0.9],
      [x, y, 1.1],
      black,
    );
  }
  for (const x of [-39.4, 39.4]) {
    for (let i = 0; i < 7; i++) {
      block(
        root,
        'Recessed decorative solder land',
        [0.85, 0.65, 0.16],
        [x, -18 + i * 5.7, 0.72],
        pads,
      );
    }
  }
}
function addStandoffs(root: Group) {
  for (const [x, y] of [
    [-29.1, 8.3],
    [12.8, 8.3],
    [-34, -22],
    [34, -22],
  ] as const) {
    const post = new Mesh(new CylinderGeometry(1.2, 1.2, 3.8, 16), polymer);
    post.name = 'Internal spacer (illustrative)';
    post.rotation.x = Math.PI / 2;
    post.position.set(x, y, -2.0);
    root.add(post);
  }
}
export function addAdvInterior(root: Group) {
  const interior = new Group();
  interior.name = 'Illustrative interior (visual only)';
  root.add(interior);
  addBoard(interior);
  addBatteryVolume(interior);
  addPortSupports(interior);
  addBoardSurface(interior);
  addStandoffs(interior);
}
