import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { studioIds } from '../src/core/studioIds';

it('declares the real sidebar and refresh command and rejects untrusted workspaces', () => {
  const manifest: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(manifest).toMatchObject({
    activationEvents: [`onView:${studioIds.projects}`],
    capabilities: {
      untrustedWorkspaces: { supported: false },
      virtualWorkspaces: false,
    },
    contributes: {
      viewsContainers: {
        activitybar: [{ id: studioIds.container, title: 'BasaltOS Studio' }],
      },
      views: { [studioIds.container]: [{ id: studioIds.projects }] },
      taskDefinitions: [
        {
          type: 'basaltStudioSimulator',
          required: ['project', 'operation', 'run'],
          properties: { projectKey: { type: 'string' } },
        },
        {
          type: 'basaltStudioBuild',
          required: ['project', 'operation', 'run'],
        },
      ],
      commands: [
        { command: studioIds.liveMetrics },
        { command: studioIds.demoMetrics },
        { command: studioIds.exportMetrics },
        { command: studioIds.refresh },
        { command: studioIds.configureSimulator },
        { command: studioIds.buildSimulator },
        { command: studioIds.launchSimulator },
        { command: studioIds.previewSimulator },
        { command: studioIds.buildBridge },
        { command: studioIds.setupWizard },
        { command: studioIds.physicalLab },
        { command: studioIds.diagnosticReport },
        { command: studioIds.advPinMap },
        { command: studioIds.buildFirmware },
        { command: studioIds.cancelFirmware },
        { command: studioIds.selectFirmware },
        { command: studioIds.compareFirmware },
        { command: studioIds.espIdfInspector },
        { command: studioIds.memoryAnalyzer },
        { command: studioIds.recoveryPackage },
        { command: studioIds.exportRecoveryPackage },
        { command: studioIds.deleteFirmware },
        { command: studioIds.clearFirmwareHistory },
        { command: studioIds.buildHost },
        { command: studioIds.runHostTests },
        { command: studioIds.openSerialAnalyzer },
        { command: studioIds.connectSerial },
        { command: studioIds.disconnectSerial },
      ],
    },
  });
});
