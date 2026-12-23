import {
  AmbientLight,
  CanvasTexture,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NearestFilter,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';

// The six official assembly components share the manufacturer's millimeter
// coordinates (X=vertical across the face, Y=horizontal, Z=thickness).

const keyPitch = 5.8;
const rowPitch = 7.5;
const topRow = 0;

function legendColor(button: HTMLButtonElement) {
  if (button.classList.contains('orange'))
    return { background: '#ee632b', foreground: '#fff' };
  if (button.classList.contains('blue'))
    return { background: '#177aac', foreground: '#fff' };
  if (button.classList.contains('green'))
    return { background: '#55c9a7', foreground: '#171717' };
  return { background: '#eeeeea', foreground: '#171717' };
}

function faceTexture(buttons: HTMLButtonElement[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 1680;
  canvas.height = 1080;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D texture unavailable');
  context.scale(20, 20);
  context.translate(42, 27);
  context.font = 'bold 2.2px Arial';
  context.textAlign = 'center';
  for (const [index, button] of buttons.entries()) {
    const col = index % 14;
    const row = Math.floor(index / 14);
    const x = (col - 6.5) * keyPitch;
    const y = topRow + row * rowPitch - 3.2;
    const style = legendColor(button);
    context.fillStyle = style.background;
    context.fillRect(x - keyPitch / 2, y - 1.5, keyPitch, 3);
    context.fillStyle = style.foreground;
    const primary = button.querySelector('b')?.textContent ?? '';
    context.fillText(primary, x, y + 0.8, 4.8);
    const secondary = button.querySelector('em')?.textContent ?? '';
    context.font = 'bold 1.2px Arial';
    context.fillStyle = '#187d9e';
    context.fillText(secondary, x + 1.8, y - 0.2, 1.8);
    context.font = 'bold 2.2px Arial';
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function plane(width: number, height: number, texture: CanvasTexture) {
  return new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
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
    geometry.addGroup(start, count * 3, index);
    start += count * 3;
  }
  if (start !== geometry.getAttribute('position').count)
    throw new Error('Invalid assembly geometry');
  return colors.map(
    (color) => new MeshStandardMaterial({ color, roughness: 0.72 }),
  );
}
function addLabel(
  group: Group,
  text: string,
  width: number,
  height: number,
  x: number,
  y: number,
  z: number,
) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = '#f2f2ef';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#171a1c';
  if (text === 'ADV') {
    ctx.font = '50px Arial';
    ctx.fillText('CARDPUTER', 384, 60);
    ctx.font = 'bold 132px Arial';
    ctx.fillText('ADV', 384, 182);
    ctx.fillStyle = '#16b9c9';
    for (const [px, py] of [
      [16, 16],
      [730, 16],
      [16, 225],
      [730, 225],
    ])
      ctx.fillRect(px ?? 0, py ?? 0, 20, 12);
    ctx.fillStyle = '#ef612b';
    ctx.fillRect(376, 196, 16, 36);
  } else {
    ctx.textAlign = 'left';
    ctx.font = 'bold 52px Arial';
    ctx.fillText('STAMP', 22, 65);
    ctx.fillStyle = '#ce2929';
    ctx.fillText('S3A', 205, 65);
    ctx.fillStyle = '#1885bb';
    ctx.font = 'bold 28px Arial';
    ctx.fillText('ESP32-S3', 360, 42);
    ctx.fillText('3D ANT', 560, 42);
    ctx.fillStyle = '#252729';
    ctx.font = 'bold 35px Arial';
    ctx.fillText('USB', 30, 121);
    ctx.fillText('GPIO', 150, 121);
    ctx.fillText('BTN', 290, 121);
    ctx.fillText('ADC', 420, 121);
    ctx.fillText('RST', 550, 121);
    const swatches = ['#22b3ca', '#21aaaf', '#edcc4d', '#dd7290', '#4cbfa8'];
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = swatches[i % swatches.length] ?? '#aaa';
      ctx.beginPath();
      ctx.arc(40 + i * 75, 186, 26, 0, 2 * Math.PI);
      ctx.fill();
    }
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  const mesh = plane(width, height, tex);
  mesh.position.set(x, y, z);
  group.add(mesh);
}

export async function initialize(host: HTMLElement) {
  const model = host.dataset.model;
  const lcd = document.querySelector<HTMLCanvasElement>('#lcd');
  const buttons = Array.from(
    document.querySelectorAll<HTMLButtonElement>('.keyboard [data-key]'),
  );
  if (!model || !lcd || buttons.length !== 56)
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
  camera.position.set(0, -34, 120);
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
  group.add(new Mesh(geometry, materials));
  scene.add(new AmbientLight(0xffffff, 1.25));
  const light = new DirectionalLight(0xffffff, 2.0);
  light.position.set(-60, 80, 120);
  scene.add(light);
  const fill = new DirectionalLight(0xc9d9ff, 1.0);
  fill.position.set(80, -70, -30);
  scene.add(fill);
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
  addLabel(group, 'ADV', 17, 12, -32, 17, 10.7);
  addLabel(group, 'STAMP S3A', 22, 16, 27.8, 16.4, 10.8);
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
    target.position.set(
      ((i % 14) - 6.5) * keyPitch,
      -Math.floor(i / 14) * rowPitch + 1,
      8.15,
    );
    target.userData.index = i;
    keys.add(target);
  }
  const markers = [28, 29].map((index) => {
    const mark = new Mesh(
      new PlaneGeometry(3.3, 1.8),
      new MeshBasicMaterial({ color: index === 28 ? '#ff8b38' : '#3aaef0' }),
    );
    mark.position.set(
      ((index % 14) - 6.5) * keyPitch,
      -Math.floor(index / 14) * rowPitch,
      8.08,
    );
    group.add(mark);
    return { mark, button: buttons[index] };
  });
  let down = new Vector2();
  renderer.domElement.addEventListener('pointerdown', (event) => {
    down = new Vector2(event.clientX, event.clientY);
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (down.distanceTo(new Vector2(event.clientX, event.clientY)) > 5) return;
    if (camera.position.z <= 0) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pick.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    ray.setFromCamera(pick, camera);
    const hit = ray.intersectObjects(keys.children)[0];
    if (!hit) return;
    const index: unknown = hit.object.userData.index;
    if (typeof index === 'number') buttons[index]?.click();
    renderer.domElement.focus();
    render();
  });
  function render() {
    if (host.closest('[hidden]')) return;
    for (const { mark, button } of markers)
      mark.visible = button?.getAttribute('aria-pressed') === 'true';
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
