import {
  CanvasTexture,
  type Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
} from 'three';

import { keyCenter, keyPitch } from './advKeyMotion';

const directionForIndex: Readonly<Record<number, number>> = {
  39: 0,
  52: -Math.PI / 2,
  53: Math.PI,
  54: Math.PI / 2,
};
function legendColor(button: HTMLButtonElement) {
  if (button.dataset.key === '8' || button.dataset.key === '13')
    return { bg: '#171717', fg: '#fff' };
  if (button.classList.contains('orange')) return { bg: '#ed6025', fg: '#fff' };
  if (button.classList.contains('blue')) return { bg: '#087da8', fg: '#fff' };
  if (button.classList.contains('green'))
    return { bg: '#63cba2', fg: '#171717' };
  return { bg: '#f0f0eb', fg: '#171717' };
}
function triangle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rotation: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.fillStyle = '#ed6229';
  ctx.beginPath();
  ctx.moveTo(0, -1.05);
  ctx.lineTo(-1.3, 0.9);
  ctx.lineTo(1.3, 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}
function keyLegend(
  ctx: CanvasRenderingContext2D,
  button: HTMLButtonElement,
  index: number,
) {
  const { x, y: faceY } = keyCenter(index);
  const y = -faceY - 3.2;
  const style = legendColor(button);
  ctx.fillStyle = style.bg;
  ctx.fillRect(x - keyPitch / 2, y - 1.5, keyPitch, 3);
  const direction = directionForIndex[index];
  if (direction !== undefined) triangle(ctx, x + 0.15, y + 0.25, direction);
  ctx.font = 'bold 2.45px Arial';
  ctx.fillStyle = style.fg;
  const primary = button.querySelector('b')?.textContent ?? '';
  ctx.fillText(primary, direction === undefined ? x : x - 0.45, y + 0.82, 4.9);
  const alternate = button.querySelector('em')?.textContent ?? '';
  ctx.font = 'bold 1.32px Arial';
  ctx.fillStyle = style.bg === '#171717' ? '#fff' : '#126f96';
  ctx.fillText(alternate, x + 1.65, y - 0.23, 1.8);
}
export function faceTexture(buttons: HTMLButtonElement[]) {
  const canvas = document.createElement('canvas');
  canvas.width = 1680;
  canvas.height = 1080;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D texture unavailable');
  context.scale(20, 20);
  context.translate(42, 27);
  context.textAlign = 'center';
  for (const [index, button] of buttons.entries())
    keyLegend(context, button, index);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export function plane(width: number, height: number, texture: CanvasTexture) {
  return new Mesh(
    new PlaneGeometry(width, height),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
    }),
  );
}
function brand(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#ecece8';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#d76c35';
  ctx.lineWidth = 9;
  for (const [x, y, sx, sy] of [
    [18, 19, 1, 1],
    [494, 19, -1, 1],
    [18, 210, 1, -1],
    [494, 210, -1, -1],
  ] as const) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(sx, sy);
    ctx.beginPath();
    ctx.moveTo(29, 0);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, 29);
    ctx.stroke();
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1c2021';
  ctx.font = 'bold 140px Arial';
  ctx.fillText('CARD', 256, 123, 463);
  ctx.font = '76px Arial';
  ctx.fillText('COMPUTER', 256, 203, 462);
  ctx.textAlign = 'left';
  ctx.font = '52px Arial';
  ctx.fillText('Mic', 31, 310);
  ctx.font = '32px Arial';
  ctx.fillText('Data/G46', 284, 278);
  ctx.fillText('Clk/G43', 284, 319);
  ctx.fillStyle = '#4aaec2';
  ctx.beginPath();
  ctx.ellipse(230, 293, 13, 26, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#252b2d';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(230, 301, 24, 0, Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#252b2d';
  ctx.fillRect(226, 324, 8, 15);
}

function stampHeader(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f2f1e9';
  ctx.fillRect(0, 0, 512, 384);
  ctx.save();
  ctx.translate(65, 320);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#222829';
  ctx.textAlign = 'left';
  ctx.font = 'bold 76px Arial';
  ctx.fillText('STAMP', 0, 0, 236);
  ctx.fillStyle = '#d64728';
  ctx.font = 'bold 103px Arial';
  ctx.fillText('S3', 238, 0, 92);
  ctx.restore();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#656662';
  ctx.font = 'bold 23px Arial';
  ctx.fillText('ESP32-S3', 112, 52);
  ctx.fillStyle = '#272a29';
  ctx.font = 'bold 32px Arial';
  ctx.fillText('CE  FCC', 112, 93);
  ctx.fillStyle = '#e5a944';
  ctx.fillRect(119, 105, 46, 48);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 21px Arial';
  ctx.fillText('M5', 127, 136);
  ctx.save();
  ctx.translate(352, 244);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#161a1b';
  ctx.font = 'bold 40px Arial';
  ctx.fillText('USB', 0, 0);
  ctx.restore();
}

// Decorative markings follow the reference's palette and overall arrangement;
// these are not an electrical pinout.
function stampPrint(ctx: CanvasRenderingContext2D) {
  const colors = ['#d75243', '#6ebbb4', '#e9c447', '#dc75a4', '#4b9fc2'];
  const labels = ['GND', 'RST', 'ADC', 'BTN', '5V', 'M5', 'USB', 'ANT'];
  for (let i = 0; i < 10; i++) {
    const x = 113 + i * 36;
    ctx.fillStyle = colors[i % colors.length] ?? '#aaa';
    ctx.fillRect(x, 12, 21, 21);
    ctx.fillStyle = '#279fbd';
    ctx.beginPath();
    ctx.arc(x + 10, 354, 10, 0, 2 * Math.PI);
    ctx.fill();
  }
  for (let i = 0; i < labels.length; i++) {
    const x = 174 + (i % 3) * 47;
    const y = 110 + Math.floor(i / 3) * 67;
    ctx.fillStyle = colors[i % colors.length] ?? '#aaa';
    ctx.fillRect(x, y, 35, 38);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px Arial';
    ctx.fillText(labels[i] ?? '', x + 2, y + 23, 31);
    ctx.fillStyle = '#515855';
    ctx.font = '12px Arial';
    ctx.fillText('S3', x + 5, y + 52);
  }
  for (let i = 0; i < 5; i++) {
    const y = 43 + i * 58;
    ctx.fillStyle = colors[(i + 2) % colors.length] ?? '#aaa';
    ctx.fillRect(407, y, 29, 43);
    ctx.fillStyle = '#373b38';
    ctx.fillRect(449, y + 4, 17, 15);
    ctx.fillRect(475, y + 23, 21, 8);
  }
  ctx.fillStyle = '#271f1e';
  ctx.fillRect(297, 58, 34, 73);
  ctx.fillStyle = '#e5ca70';
  ctx.fillRect(304, 67, 20, 54);
  ctx.fillStyle = '#303d3b';
  ctx.font = 'bold 28px Arial';
  ctx.fillText('M5', 111, 240);
  ctx.font = '20px Arial';
  ctx.fillText('STAMP', 112, 277);
  ctx.fillText('S3', 112, 305);
  ctx.fillStyle = '#d96258';
  ctx.fillRect(354, 278, 30, 49);
  ctx.fillStyle = '#3eaaa8';
  ctx.fillRect(392, 290, 32, 37);
}
function labelTexture(painter: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D decal unavailable');
  painter(context);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}
export function addFaceArtwork(group: Group) {
  const label = plane(17.2, 12.9, labelTexture(brand));
  label.position.set(-32, 17.4, 10.7);
  group.add(label);
  const module = plane(
    22,
    16.5,
    labelTexture((ctx) => {
      stampHeader(ctx);
      stampPrint(ctx);
    }),
  );
  module.position.set(27.8, 16.4, 10.8);
  group.add(module);
}

function rearLegend(ctx: CanvasRenderingContext2D) {
  ctx.scale(512 / 84, 384 / 9);
  ctx.fillStyle = '#262626';
  ctx.font = 'bold 2px Arial';
  ctx.fillText('STAMP', 2, 1.8);
  ctx.fillStyle = '#d83235';
  ctx.font = 'bold 2.8px Arial';
  ctx.fillText('S3A', 3, 5.2);
  ctx.fillStyle = '#282a2b';
  ctx.font = 'bold 1.8px Arial';
  ctx.fillText('BtnG0', 17, 1.8);
  ctx.fillText('OFF/ON', 29, 1.8);
  ctx.fillText('microSD', 50, 1.8);
  ctx.fillText('BtnRst', 60, 1.8);
  ctx.fillText('IR', 77, 5.1);
}
function groveLegend(ctx: CanvasRenderingContext2D) {
  const labels = ['G', '5V', 'G2', 'G1'];
  const backgrounds = ['#1b1b1b', '#d7372d', '#efce3c', '#f3f1e8'];
  for (let i = 0; i < labels.length; i++) {
    ctx.fillStyle = backgrounds[i] ?? '#fff';
    ctx.fillRect(i * 128, 0, 128, 384);
    ctx.textAlign = 'center';
    ctx.font = 'bold 100px Arial';
    ctx.fillStyle = i < 2 ? '#fff' : '#171717';
    ctx.fillText(labels[i] ?? '', i * 128 + 64, 230, 120);
  }
}
export function addSideArtwork(group: Group) {
  const rear = plane(84, 9, labelTexture(rearLegend));
  rear.position.set(0, 27.08, 5.8);
  rear.rotation.set(Math.PI / 2, Math.PI, 0);
  group.add(rear);
  const grove = plane(10.2, 1.55, labelTexture(groveLegend));
  grove.position.set(-42.11, 19.1, 6.05);
  grove.quaternion.setFromRotationMatrix(
    new Matrix4().makeBasis(
      new Vector3(0, -1, 0),
      new Vector3(0, 0, 1),
      new Vector3(-1, 0, 0),
    ),
  );
  group.add(grove);
}
