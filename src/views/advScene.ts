import {
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

import {
  addFaceArtwork,
  addSideArtwork,
  faceTexture,
  plane,
} from './advArtwork';
import { addBottomArtwork } from './advBottomArtwork';
import { addAdvDetails } from './advDetails';
import { addAdvInterior } from './advInterior';
import {
  createKeyMotion,
  keyCenter,
  keyCount,
  keyPitch,
  rowPitch,
} from './advKeyMotion';

// The six official assembly components share the manufacturer's millimeter
// coordinates (X=vertical across the face, Y=horizontal, Z=thickness).

// The uncolored original CAD exposes a narrow LCD subassembly edge at the
// rear. Its exterior-facing faces match the surrounding light housing.
function rearTrimGroups(
  geometry: ReturnType<STLLoader['parse']>,
  start: number,
  count: number,
) {
  const vertices = geometry.getAttribute('position');
  let first = start;
  let material = 5;
  for (let i = start; i < start + count; i += 3) {
    const exterior =
      (vertices.getX(i) + vertices.getX(i + 1) + vertices.getX(i + 2)) / 3 <
      -26.4;
    const next = exterior ? 1 : 5;
    if (next === material) continue;
    if (i > first) geometry.addGroup(first, i - first, material);
    first = i;
    material = next;
  }
  geometry.addGroup(first, start + count - first, material);
}

function assemblyMaterials(geometry: ReturnType<STLLoader['parse']>) {
  const partCounts = [39168, 17928, 5600, 4206, 588, 266];
  const colors = [
    '#1b1b1b',
    '#d8d8d5',
    '#414243',
    '#222525',
    '#b6b7b7',
    '#101113',
  ];
  let start = 0;
  for (const [index, count] of partCounts.entries()) {
    if (index === 5) rearTrimGroups(geometry, start, count * 3);
    else geometry.addGroup(start, count * 3, index);
    start += count * 3;
  }
  if (start !== geometry.getAttribute('position').count)
    throw new Error('Invalid assembly geometry');
  return colors.map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.72 }),
  );
}
function addLighting(scene: Scene, renderer: WebGLRenderer) {
  scene.add(new AmbientLight(0xffffff, 0.6));
  scene.add(new HemisphereLight(0xf2f5ff, 0x7d7770, 0.9));
  const light = new DirectionalLight(0xfff3e4, 2.2);
  light.position.set(-34, 45, 130);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {
    left: -72,
    right: 72,
    top: 72,
    bottom: -72,
    near: 1,
    far: 270,
  });
  light.shadow.bias = -0.00025;
  light.shadow.normalBias = 0.06;
  light.shadow.radius = 3;
  light.shadow.camera.updateProjectionMatrix();
  scene.add(light);
  const fill = new DirectionalLight(0xd0e0ff, 0.65);
  fill.position.set(80, -70, -30);
  scene.add(fill);
  const floor = new Mesh(
    new PlaneGeometry(190, 160),
    new ShadowMaterial({ opacity: 0.17 }),
  );
  floor.position.z = -9.6;
  floor.receiveShadow = true;
  scene.add(floor);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
}

export async function initialize(host: HTMLElement) {
  const model = host.dataset.model;
  const lcd = document.querySelector<HTMLCanvasElement>('#lcd');
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.keyboard [data-key]'),
  );
  if (!model || !lcd || buttons.length !== keyCount)
    throw new Error('Incomplete scene');
  const response = await fetch(model);
  if (!response.ok) throw new Error('CAD unavailable');
  const bytes = await response.arrayBuffer();
  if (bytes.byteLength !== 3387884) throw new Error('Unexpected assembly size');
  const geometry = new STLLoader().parse(bytes);
  const materials = assemblyMaterials(geometry);
  geometry.rotateZ(-Math.PI / 2);
  const scene = new Scene();
  const camera = new PerspectiveCamera(38, 1, 0.1, 500);
  camera.position.set(0, -36, 112);
  camera.up.set(0, 1, 0);
  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.tabIndex = 0;
  renderer.domElement.setAttribute(
    'aria-label',
    'Interactive 3D Cardputer ADV',
  );
  host.append(renderer.domElement);
  const group = new Group();
  scene.add(group);
  const shell = new Mesh(geometry, materials);
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);
  addAdvDetails(group);
  addAdvInterior(group);
  addLighting(scene, renderer);
  const keyMotion = createKeyMotion(geometry);
  const texture = new CanvasTexture(lcd);
  texture.colorSpace = SRGBColorSpace;
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestFilter;
  const screen = new Mesh(
    new PlaneGeometry(25.2, 14.175),
    new MeshBasicMaterial({ map: texture, toneMapped: false }),
  );
  screen.position.set(-8.8, 17.1, 9.2);
  group.add(screen);
  const labels = plane(84, 54, faceTexture(buttons));
  labels.position.z = 7.9;
  group.add(labels);
  addFaceArtwork(group);
  addSideArtwork(group);
  addBottomArtwork(group);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  controls.minDistance = 70;
  controls.maxDistance = 250;
  controls.target.set(0, 0, 1);
  controls.update();
  const ray = new Raycaster();
  const pick = new Vector2();
  // Use geometric key centers measured from the official mesh, not a second
  // simulator or a different keyboard mapping.
  const keys = new Group();
  group.add(keys);
  for (let i = 0; i < buttons.length; i++) {
    const target = new Mesh(
      new PlaneGeometry(keyPitch, rowPitch),
      new MeshBasicMaterial({ visible: false }),
    );
    const center = keyCenter(i);
    target.position.set(center.x, center.y + 1, 8.15);
    target.userData.index = i;
    keys.add(target);
  }
  function pickIndex(event: PointerEvent): number | undefined {
    if (camera.position.z <= 0) return undefined;
    const rect = renderer.domElement.getBoundingClientRect();
    pick.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(pick, camera);
    const hit = ray.intersectObjects(keys.children)[0];
    const index: unknown = hit?.object.userData.index;
    return typeof index === 'number' && !buttons[index]?.disabled
      ? index
      : undefined;
  }
  let down = new Vector2();
  renderer.domElement.addEventListener('pointerdown', (event) => {
    down = new Vector2(event.clientX, event.clientY);
    const index = pickIndex(event);
    if (index !== undefined && keyMotion.press(index))
      renderer.shadowMap.needsUpdate = true;
    render();
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (keyMotion.release()) renderer.shadowMap.needsUpdate = true;
    if (down.distanceTo(new Vector2(event.clientX, event.clientY)) <= 5) {
      const index = pickIndex(event);
      if (index !== undefined) buttons[index]?.click();
    }
    renderer.domElement.focus();
    render();
  });
  renderer.domElement.addEventListener('pointercancel', () => {
    if (keyMotion.release()) renderer.shadowMap.needsUpdate = true;
    render();
  });
  renderer.domElement.addEventListener('pointerleave', () => {
    if (keyMotion.release()) renderer.shadowMap.needsUpdate = true;
    render();
  });
  function render() {
    if (host.closest('[hidden]')) return;
    if (
      keyMotion.setLatched(
        [28, 29].filter(
          (index) => buttons[index]?.getAttribute('aria-pressed') === 'true',
        ),
      )
    )
      renderer.shadowMap.needsUpdate = true;
    texture.needsUpdate = true;
    renderer.render(scene, camera);
  }
  function resize() {
    const width = Math.max(host.clientWidth, 1);
    const height = Math.max(host.clientHeight, 1);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    render();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  controls.addEventListener('change', render);
  window.addEventListener('message', render);
  window.addEventListener(
    'pagehide',
    () => {
      observer.disconnect();
      controls.dispose();
      renderer.dispose();
    },
    { once: true },
  );
  resize();
  host.dataset.ready = 'true';
}

const host =
  typeof document === 'undefined'
    ? null
    : document.querySelector<HTMLElement>('#adv3d-host');
if (host) {
  void initialize(host).catch(() => {
    host.textContent = '3D unavailable. Use the existing device view below.';
  });
}
