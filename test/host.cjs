const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');

const vscode = require('vscode');

const { ProjectTree } = require('../dist/views/projectTree.js');
const { readLocalMarker } = require('../dist/workspace/localMarkers.js');
const { detectProject } = require('../dist/workspace/projectDetection.js');

exports.run = async function () {
  const extension = vscode.extensions.getExtension(
    'Sergiito13.basalt-os-studio',
  );
  assert.ok(extension, 'Extension not discovered');
  await extension.activate();
  assert.equal(extension.isActive, true);
  const commands = await vscode.commands.getCommands(true);
  assert.ok(
    commands.includes('basaltStudio.refresh'),
    'Refresh command not registered',
  );
  await vscode.commands.executeCommand('basaltStudio.refresh');
  const root = await mkdtemp(join(tmpdir(), 'basalt-host-'));
  const tree = new ProjectTree(
    () => [{ name: 'fixture', uri: vscode.Uri.file(root), index: 0 }],
    (folder) => detectProject((marker) => readLocalMarker(folder, marker)),
  );
  try {
    assert.equal(
      (await tree.getChildren())[0].description,
      'Not a BasaltOS project',
    );
    await writeFile(
      join(root, 'CMakeLists.txt'),
      'project(BasaltOS VERSION 0.0.1)',
    );
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    assert.equal((await tree.getChildren())[0].description, 'BasaltOS project');
  } finally {
    tree.dispose();
    await rm(root, { recursive: true, force: true });
  }
};
