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

// Reference: M5Stack Cardputer product front photograph.
// The markings are visual ornamentation, not an electrical connection guide.
function stampTitle(ctx: CanvasRenderingContext2D) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#343433';
  ctx.font = '44px Arial';
  ctx.fillText('STAMP', 79, 48, 177);
  ctx.fillStyle = '#d94229';
  ctx.font = 'bold 84px Arial';
  ctx.fillText('S3', 250, 51, 117);
  ctx.fillStyle = '#e85d39';
  ctx.fillRect(85, 66, 45, 37);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 3;
  for (const radius of [7, 12, 17]) {
    ctx.beginPath();
    ctx.arc(91, 94, radius, -Math.PI / 2, 0);
    ctx.stroke();
  }
  ctx.fillStyle = '#222';
  ctx.font = 'bold 27px Arial';
  ctx.fillText('ESP32-S3FN8', 137, 82, 148);
  ctx.fillStyle = '#2c718e';
  ctx.font = '23px Arial';
  ctx.fillText('3D ANT', 218, 104, 85);
  ctx.font = 'bold 28px Arial';
  ctx.fillText('M5', 314, 106, 49);
  ctx.font = 'bold 16px Arial';
  ctx.fillText('STACK', 312, 123, 53);
  ctx.fillStyle = '#343434';
  ctx.font = '16px Arial';
  ctx.fillText('Dual Core 240MHz', 85, 127);
  ctx.fillText('Wi-Fi 2.4GHz / BLE', 85, 146);
  ctx.fillText('8MB FLASH', 85, 165);
  ctx.fillText('5V DC INPUT', 85, 185);
  ctx.font = '13px Arial';
  ctx.fillText('M5STACK TECHNOLOGY', 85, 201);
}
function stampSymbols(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#264e41';
  ctx.beginPath();
  ctx.ellipse(194, 237, 60, 23, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(138, 220, 100, 34);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 28px Arial';
  ctx.fillText('BTN', 142, 246);
  ctx.fillStyle = '#ed5d37';
  ctx.beginPath();
  ctx.arc(243, 237, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px Arial';
  ctx.fillText('0', 237, 245);
  ctx.fillStyle = '#343434';
  ctx.font = 'bold 19px Arial';
  ctx.fillText('LED', 84, 218);
  ctx.fillText('RGB', 84, 238);
  ctx.font = 'bold 43px Arial';
  ctx.fillText('FCC', 107, 301, 101);
  ctx.font = 'bold 54px Arial';
  ctx.fillText('CE', 211, 304, 90);
  ctx.font = 'bold 36px Arial';
  ctx.fillText('USB', 141, 351, 118);
  ctx.font = 'bold 15px Arial';
  ctx.fillText('GPIO+ADC', 51, 318);
  ctx.fillText('RESET', 50, 365);
  ctx.strokeStyle = '#424242';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(93, 262);
  ctx.lineTo(115, 284);
  ctx.lineTo(91, 284);
  ctx.closePath();
  ctx.stroke();
  ctx.fillStyle = '#d84354';
  ctx.fillRect(113, 366, 175, 19);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px Arial';
  ctx.fillText('USB TYPE-C / SERIAL', 120, 381, 164);
}

function stampPads(ctx: CanvasRenderingContext2D) {
  // Dense, staggered colored dots give the print its distinctive margins.
  for (let i = 0; i < 10; i++) {
    for (const [x, offset] of [
      [15, 0],
      [42, 13],
    ] as const) {
      ctx.fillStyle = '#24a9c5';
      ctx.beginPath();
      ctx.arc(x, 20 + i * 27 + offset, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), x, 24 + i * 27 + offset);
    }
  }
  const palette = ['#d64539', '#e7cc45', '#4ebd9d', '#a97cb9', '#43afd0'];
  for (const [i, color] of [
    ...palette,
    ...palette,
    ...palette,
    ...palette,
  ].entries()) {
    const x = i < 10 ? 353 : 32;
    const y = 206 + (i % 10) * 28;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#252826';
    ctx.font = 'bold 12px Arial';
    ctx.fillText(String(i), x, y + 4);
  }
  ctx.textAlign = 'left';
  const details = [
    ['#48aac5', 'UART', 'TX/RX'],
    ['#d78e54', 'I2C', 'SDA/SCL'],
    ['#4ebc9c', 'SPI', 'CLK/DAT'],
    ['#c97bad', 'PWM', 'ADC'],
    ['#e5c239', '3V3', 'GND'],
  ] as const;
  for (const [i, [color, title, detail]] of details.entries()) {
    const y = 394 + i * 18;
    ctx.fillStyle = color;
    ctx.fillRect(64, y, 7, 12);
    ctx.fillRect(211, y, 7, 12);
    ctx.fillStyle = '#414742';
    ctx.font = 'bold 12px Arial';
    ctx.fillText(title, 75, y + 11);
    ctx.font = '11px Arial';
    ctx.fillText(detail, 115, y + 11);
    ctx.fillText('M5STAMP', 222, y + 11, 72);
    ctx.fillStyle = color;
    ctx.fillRect(294, y, 24, 12);
  }
  ctx.fillStyle = '#d24733';
  ctx.fillRect(145, 486, 121, 13);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px Arial';
  ctx.fillText('M5STACK.COM', 163, 496);
}

function stampArtwork(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#eaece5';
  ctx.fillRect(0, 0, 512, 384);
  ctx.save();
  ctx.translate(0, 384);
  ctx.rotate(-Math.PI / 2);
  stampTitle(ctx);
  stampSymbols(ctx);
  stampPads(ctx);
  ctx.restore();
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
  const module = plane(22, 16.5, labelTexture(stampArtwork));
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
