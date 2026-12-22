const assert = require('node:assert/strict');
const vscode = require('vscode');
exports.run = async function () {
  const extension = vscode.extensions.getExtension(
    'Sergiito13.basalt-os-studio',
  );
  assert.ok(extension, 'Extension not discovered');
  await extension.activate();
  assert.equal(extension.isActive, true);
};
