import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

// Official MIT-licensed M5Stack geometry, both assembled and separated parts.
const sourceHash =
  '50c2b2a72694dd7461125489d99a2f863630bb0c224f86f98f95dda15ae45c00';
const source = readFileSync(process.argv[2]);
if (createHash('sha256').update(source).digest('hex') !== sourceHash)
  throw new Error('Unrecognized upstream CAD revision');
const count = source.readUInt32LE(80);
if (source.length !== 84 + 50 * count) throw new Error('Invalid STL');
const assembled = [];
for (let i = 0; i < count; i++) {
  const offset = 84 + i * 50;
  // The six assembled components are centered at Y=0; the individual
  // duplicate pieces are translated apart along positive Y in the CAD.
  const ys = [16, 28, 40].map((delta) => source.readFloatLE(offset + delta));
  if (ys.every((y) => Math.abs(y) < 43)) assembled.push(offset);
}
if (assembled.length !== 67756)
  throw new Error('Unexpected assembly triangle count');
// Split the assembled mesh into its six connected solids. Weld by coordinates
// at a tolerance of 0.0001 mm; each solid is a separate renderer material.
const parents = Int32Array.from(assembled, (_, i) => i);
const vertices = new Map();
function root(i) {
  while (parents[i] !== i) {
    parents[i] = parents[parents[i]];
    i = parents[i];
  }
  return i;
}
for (const [i, offset] of assembled.entries()) {
  for (let v = 0; v < 3; v++) {
    const id = [0, 4, 8]
      .map((delta) =>
        Math.round(source.readFloatLE(offset + 12 + v * 12 + delta) * 1e4),
      )
      .join(',');
    const previous = vertices.get(id);
    if (previous === undefined) vertices.set(id, i);
    else parents[root(i)] = root(previous);
  }
}
const groups = new Map();
for (const [i, offset] of assembled.entries()) {
  const id = root(i);
  if (!groups.has(id)) groups.set(id, []);
  groups.get(id).push(offset);
}
const parts = [...groups.values()].sort((a, b) => b.length - a.length);
if (parts.map((p) => p.length).join(',') !== '39168,17928,5600,4206,588,266')
  throw new Error('Unexpected assembly solid layout');
const output = Buffer.alloc(84 + assembled.length * 50);
output.write('BasaltOS Studio: M5Stack Cardputer ADV assembled geometry', 0);
output.writeUInt32LE(assembled.length, 80);
for (const [index, offset] of parts.flat().entries())
  source.copy(output, 84 + index * 50, offset, offset + 50);
writeFileSync(process.argv[3], output);
console.log(
  `Extracted ${assembled.length} official assembly triangles in ${parts.length} solids`,
);
