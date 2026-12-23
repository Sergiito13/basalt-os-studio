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
  ctx.fillStyle = '#f4f3ef';
  ctx.fillRect(0, 0, 512, 384);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#1c2021';
  ctx.font = '43px Arial';
  ctx.fillText('CARDPUTER', 256, 91);
  ctx.font = 'bold 158px Arial';
  ctx.fillText('ADV', 256, 240);
  ctx.strokeStyle = '#1bbac8';
  ctx.lineWidth = 10;
  for (const [x, y, sx, sy] of [
    [22, 22, 1, 1],
    [490, 22, -1, 1],
    [22, 300, 1, -1],
    [490, 300, -1, -1],
  ]) {
    ctx.save();
    ctx.translate(x ?? 0, y ?? 0);
    ctx.scale(sx ?? 1, sy ?? 1);
    ctx.beginPath();
    ctx.moveTo(30, 0);
    ctx.lineTo(0, 0);
    ctx.lineTo(0, 30);
    ctx.stroke();
    ctx.restore();
  }
  ctx.fillStyle = '#ed6728';
  ctx.beginPath();
  ctx.ellipse(256, 294, 13, 26, 0, 0, 2 * Math.PI);
  ctx.fill();
  ctx.strokeStyle = '#212323';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(256, 302, 24, 0, Math.PI);
  ctx.stroke();
  ctx.fillStyle = '#212323';
  ctx.fillRect(252, 324, 8, 15);
}
function stampHeader(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f0f1ed';
  ctx.fillRect(0, 0, 512, 384);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#172328';
  ctx.font = 'bold 37px Arial';
  ctx.fillText('STAMP', 19, 51);
  ctx.fillStyle = '#dc282a';
  ctx.font = 'bold 49px Arial';
  ctx.fillText('S3A', 20, 97);
  ctx.fillStyle = '#168ab3';
  ctx.font = 'bold 28px Arial';
  ctx.fillText('M5', 22, 130);
  ctx.fillStyle = '#364a54';
  ctx.font = 'bold 24px Arial';
  ctx.fillText('ESP32-S3', 114, 31);
  ctx.fillStyle = '#176f93';
  ctx.fillRect(350, 9, 133, 34);
  ctx.fillStyle = 'white';
  ctx.font = 'bold 22px Arial';
  ctx.fillText('3D ANT', 361, 34);
  ctx.fillStyle = '#172328';
  ctx.font = 'bold 40px Arial';
  ctx.fillText('USB', 220, 95);
  ctx.fillStyle = '#253034';
  ctx.font = 'bold 35px Arial';
  ctx.fillText('FCC CE', 201, 140);
}
function stampPrint(ctx: CanvasRenderingContext2D) {
  const labels = [
    'BTN',
    'RST',
    'ADC',
    'USB',
    'GPIO',
    'M5',
    'GND',
    '3V3',
    '5V',
    'ANT',
  ];
  const colors = [
    '#1aaac6',
    '#1baba7',
    '#e7bf39',
    '#d96385',
    '#3dba99',
    '#9c6bbe',
    '#eb8050',
  ];
  for (let i = 0; i < labels.length; i++) {
    const x = 26 + (i % 5) * 96;
    const y = 161 + Math.floor(i / 5) * 59;
    ctx.fillStyle = colors[i % colors.length] ?? '#aaa';
    ctx.fillRect(x, y, 80, 31);
    ctx.fillStyle = '#fcfcfc';
    ctx.font = 'bold 18px Arial';
    ctx.fillText(labels[i] ?? '', x + 6, y + 22);
    ctx.fillStyle = '#47545a';
    ctx.font = '13px Arial';
    ctx.fillText('STAMP S3A', x, y + 45);
  }
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = colors[i % colors.length] ?? '#aaa';
    ctx.beginPath();
    ctx.arc(26 + i * 51, 333, 19, 0, 2 * Math.PI);
    ctx.fill();
  }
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
