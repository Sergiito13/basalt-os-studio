import { CanvasTexture, type Group, SRGBColorSpace } from 'three';

import { plane } from './advArtwork';

// Original vector artwork based on the visible underside decal of the ADV.
// This is an appearance asset, not a circuit diagram or hardware specification.
function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color = '#283034',
  bold = false,
) {
  ctx.fillStyle = color;
  ctx.font = `${bold ? 'bold ' : ''}${size}px Arial`;
  ctx.fillText(value, x, y);
}
function block(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  primary: string,
  secondary: string,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
  text(ctx, primary, x + 0.6, y + h * 0.42, 1.65, '#fff', true);
  text(ctx, secondary, x + 0.6, y + h * 0.77, 1.05, '#fff');
}
function outline(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = '#f1f0eb';
  ctx.beginPath();
  ctx.moveTo(-40, -17);
  ctx.lineTo(-16, -17);
  ctx.lineTo(-10, -23.2);
  ctx.lineTo(10, -23.2);
  ctx.lineTo(16, -17);
  ctx.lineTo(40, -17);
  ctx.lineTo(40, 23);
  ctx.lineTo(16, 23);
  ctx.lineTo(10, 17);
  ctx.lineTo(-12, 17);
  ctx.lineTo(-18, 23);
  ctx.lineTo(-40, 23);
  ctx.closePath();
  ctx.fill();
}
function line(
  ctx: CanvasRenderingContext2D,
  points: readonly [number, number][],
  color: string,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 0.18;
  ctx.beginPath();
  for (const [index, [x, y]] of points.entries()) {
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}
function leftPanel(ctx: CanvasRenderingContext2D) {
  block(ctx, -28, -15.6, 5.4, 5.1, 'ES', '8311', '#565b60');
  text(ctx, 'AUDIO', -39, -14.8, 1.25, '#147774', true);
  for (const [i, color] of [
    '#27c08c',
    '#7869ab',
    '#edb939',
    '#ec9b36',
  ].entries()) {
    ctx.fillStyle = color;
    ctx.fillRect(-39 + i * 2.45, -13.6, 1.85, 2.4);
  }
  block(ctx, -34, -6.5, 6, 4.7, 'NS', '4150', '#555b65');
  text(ctx, 'SPEAKER', -40, 0, 1.25, '#5947a8', true);
  text(ctx, 'USB', -39.4, 4.2, 1.6, '#292d30', true);
  text(ctx, 'C', -39.5, 6.8, 3.2, '#e56936', true);
  block(ctx, -30, 2.5, 5.4, 6.4, 'IMU', 'BMI270', '#299ac1');
  text(ctx, 'STAMP', -39, 13, 2.45, '#202527', true);
  ctx.fillStyle = '#303435';
  ctx.fillRect(-39.5, 13.7, 13.2, 7.7);
  ctx.fillStyle = '#f7f6ec';
  ctx.fillRect(-38.9, 14.3, 12, 6.5);
  text(ctx, 'S3A', -38, 19.8, 4.9, '#d42f31', true);
  text(ctx, 'ESP32-S3', -39, 22.4, 1.4, '#a35f48');
  block(ctx, -24, 11, 6.2, 5.3, 'TCA', '8418', '#62686e');
  line(
    ctx,
    [
      [-25, -10],
      [-21, -7],
      [-22, 1],
      [-26, 4],
    ],
    '#8cadb4',
  );
  line(
    ctx,
    [
      [-27, -3],
      [-21, -3],
      [-21, 2],
    ],
    '#cc925f',
  );
}
function centerPanel(ctx: CanvasRenderingContext2D) {
  text(ctx, 'EXT  •  14P', -8.7, -21.2, 1.7, '#24292b', true);
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle =
      ['#d84a41', '#343836', '#deb840', '#4ab3a4'][i % 4] ?? '#aaa';
    ctx.fillRect(-9.1 + i * 2.6, -20.6, 2.1, 2.5);
  }
  text(ctx, 'SWITCH', -13.8, -15, 1.3, '#222629', true);
  block(ctx, -13.5, -14.2, 6.5, 3.4, 'ON', 'POWER', '#238eb6');
  text(ctx, 'BAT', 2, -13.7, 3.4, '#292c2c', true);
  text(ctx, 'INTERNAL', 1.9, -11.2, 1.1);
  block(ctx, -17.5, -3.2, 7.5, 4.8, 'CHG-IC', 'POWER', '#d97542');
  block(ctx, -1.6, -6.7, 5.1, 3.3, 'MOS', '', '#666a6e');
  line(
    ctx,
    [
      [-10.5, -1],
      [-5, -1],
      [-3, -5],
      [1, -8],
    ],
    '#cb8d65',
  );
  line(
    ctx,
    [
      [-7, -12],
      [-2, -12],
      [-2, -7],
    ],
    '#86aeb7',
  );
}
function matrix(ctx: CanvasRenderingContext2D) {
  const x = -13,
    y = 6.2;
  ctx.strokeStyle = '#898b78';
  ctx.lineWidth = 0.12;
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 4.05, y);
    ctx.lineTo(x + i * 4.05, y + 9.5);
    ctx.stroke();
    text(ctx, `C${i}`, x + i * 4.05 - 0.65, y - 0.4, 0.9);
  }
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    ctx.moveTo(x, y + i * 1.35);
    ctx.lineTo(x + 24.3, y + i * 1.35);
    ctx.stroke();
  }
  text(ctx, 'KEY MATRIX 4×14', -9, 16.8, 1.3, '#303632', true);
}
function rightPanel(ctx: CanvasRenderingContext2D) {
  block(ctx, 22.2, -16, 9.4, 5, 'DC/DC', 'POWER', '#cc6090');
  block(ctx, 17.5, -8.8, 9.2, 5, 'DC/DC', 'POWER', '#cc6090');
  text(ctx, '3V3', 32.8, -13.3, 1.3, '#b36e52', true);
  text(ctx, '5V', 28.3, -6, 1.4, '#b36e52', true);
  line(
    ctx,
    [
      [8, -12],
      [13, -17],
      [22.2, -13],
    ],
    '#c08d79',
  );
  line(
    ctx,
    [
      [2.3, -5],
      [12, -5],
      [17.5, -6.4],
    ],
    '#c08d79',
  );
  ctx.fillStyle = '#24292c';
  ctx.fillRect(25, 4, 14.5, 11.6);
  ctx.fillStyle = '#f7f6ed';
  ctx.fillRect(25.5, 4.5, 13.5, 7.5);
  text(ctx, '1.14"', 27.1, 7.6, 3.3, '#171b1b', true);
  text(ctx, 'IPS-LCD', 26, 11.2, 2.25, '#171b1b', true);
  text(ctx, 'ST7789V2', 25.7, 14.4, 1.65, '#fff', true);
  text(ctx, 'M5', 30.3, 20.7, 4.6, '#1083a9', true);
  text(ctx, 'STACK', 30.8, 22.8, 1.65, '#1b2020', true);
}
function cutouts(ctx: CanvasRenderingContext2D) {
  ctx.globalCompositeOperation = 'destination-out';
  for (const x of [29.1, -12.8]) {
    ctx.beginPath();
    ctx.arc(x, -8.3, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}
export function addBottomArtwork(root: Group) {
  const canvas = document.createElement('canvas');
  canvas.width = 1640;
  canvas.height = 1040;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Bottom artwork unavailable');
  ctx.scale(20, 20);
  ctx.translate(41, 26);
  outline(ctx);
  leftPanel(ctx);
  centerPanel(ctx);
  matrix(ctx);
  rightPanel(ctx);
  text(ctx, 'CARDPUTER', -12.4, 21.3, 2.8, '#b5b8b8');
  ctx.fillStyle = '#207eac';
  ctx.fillRect(8.7, 18.1, 6.4, 4.1);
  text(ctx, 'ADV', 9.2, 21, 2.2, '#fff', true);
  cutouts(ctx);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const decal = plane(82, 52, texture);
  decal.name = 'Underside illustration (visual)';
  decal.position.z = -9.045;
  decal.rotation.y = Math.PI;
  root.add(decal);
}
