import { expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { studioIds } from '../src/core/studioIds';
import { ProjectTree } from '../src/views/projectTree';
import type { ProjectStatus } from '../src/workspace/projectDetection';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());

it('returns empty children when no folder is open', async () => {
  const detect = vi.fn();
  const tree = new ProjectTree(() => [], detect);
  expect(await tree.getChildren()).toEqual([]);
  expect(detect).not.toHaveBeenCalled();
  tree.refresh();
  tree.dispose();
});

it('groups projects and exposes only actual simulator commands', async () => {
  const folders = [
    { name: 'basalt', uri: vscode.Uri.file('/fixture/basalt'), index: 0 },
    { name: 'other', uri: vscode.Uri.file('/fixture/other'), index: 1 },
    { name: 'remote', uri: vscode.Uri.parse('remote:/fixture'), index: 2 },
  ];
  const detect = vi
    .fn<(root: string) => Promise<ProjectStatus>>()
    .mockResolvedValueOnce('recognized')
    .mockResolvedValueOnce('notBasalt');
  const tree = new ProjectTree(() => folders, detect);
  const roots = await tree.getChildren();
  expect(roots.map((item) => item.label)).toEqual([
    'PROJECT',
    'SIMULATOR',
    'FIRMWARE',
    'DEVICE',
  ]);
  expect(detect).not.toHaveBeenCalled();
  const [project, simulator, firmware, device] = roots;
  if (!project || !simulator || !firmware || !device)
    throw new Error('Expected sections');
  const children = await tree.getChildren(project);
  expect(children.map((item) => item.description)).toEqual([
    'BasaltOS project',
    'Not a BasaltOS project',
    'Local folders only',
  ]);
  expect(detect).toHaveBeenCalledTimes(2);
  const first = children[0];
  if (!first) throw new Error('Expected project item');
  expect(tree.getTreeItem(first)).toBe(first);
  expect(await tree.getChildren(first)).toEqual([]);
  expect(
    (await tree.getChildren(simulator)).map((item) => item.command?.command),
  ).toEqual([
    studioIds.configureSimulator,
    studioIds.buildSimulator,
    studioIds.buildBridge,
    studioIds.previewSimulator,
    studioIds.launchSimulator,
  ]);
  const tools = await tree.getChildren(firmware);
  expect(tools.map((item) => item.command?.command)).toEqual([
    studioIds.buildFirmware,
    studioIds.cancelFirmware,
    studioIds.selectFirmware,
    studioIds.compareFirmware,
    studioIds.espIdfInspector,
    studioIds.memoryAnalyzer,
    studioIds.recoveryPackage,
    studioIds.exportRecoveryPackage,
    studioIds.deleteFirmware,
    studioIds.clearFirmwareHistory,
    studioIds.buildHost,
    studioIds.runHostTests,
    undefined,
  ]);
  const devices = await tree.getChildren(device);
  expect(devices).toHaveLength(11);
  expect(devices.map((item) => item.command?.command)).toEqual([
    studioIds.setupWizard,
    studioIds.physicalLab,
    studioIds.diagnosticReport,
    studioIds.advPinMap,
    studioIds.liveMetrics,
    studioIds.demoMetrics,
    studioIds.exportMetrics,
    undefined,
    studioIds.openSerialAnalyzer,
    studioIds.connectSerial,
    studioIds.disconnectSerial,
  ]);
  expect(devices[7]?.command).toBeUndefined();
  tree.dispose();
});
