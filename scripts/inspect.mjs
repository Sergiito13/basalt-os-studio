import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { strFromU8, unzipSync } from 'fflate';
const zip = unzipSync(readFileSync('studio.vsix'));
const allowed = [
  '[Content_Types].xml',
  'extension.vsixmanifest',
  'extension/package.json',
  'extension/readme.md',
  'extension/changelog.md',
  'extension/dist/extension.js',
];
for (const path of Object.keys(zip)) {
  console.log(path);
  assert.ok(allowed.includes(path), 'Unexpected VSIX entry: ' + path);
}
const manifest = JSON.parse(strFromU8(zip['extension/package.json']));
assert.equal(manifest.main, './dist/extension.js');
assert.deepEqual(
  Buffer.from(zip['extension/dist/extension.js']),
  readFileSync(manifest.main),
);
assert.ok(zip['extension.vsixmanifest'] && zip['[Content_Types].xml']);
