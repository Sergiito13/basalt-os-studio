import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { strFromU8, unzipSync } from 'fflate';

const zip = unzipSync(readFileSync('studio.vsix'));
const required = [
  '[Content_Types].xml',
  'extension.vsixmanifest',
  'extension/package.json',
  'extension/readme.md',
  'extension/changelog.md',
  'extension/media/basalt-studio.svg',
  'extension/media/cardputer-adv.stl',
  'extension/media/cardputer-adv.LICENSE.txt',
  'extension/dist/views/advScene.js',
  'extension/dist/views/advDetails.js',
  'extension/dist/views/advInterior.js',
  'extension/dist/views/advArtwork.js',
  'extension/dist/views/advBottomArtwork.js',
  'extension/dist/views/advKeyMotion.js',
  'extension/dist/extension.js',
  'extension/dist/core/studioIds.js',
  'extension/dist/core/espIdfConfig.js',
  'extension/dist/workspace/espIdfSources.js',
  'extension/dist/workspace/fixedPaths.js',
  'extension/dist/workspace/sdkPin.js',
  'extension/dist/workspace/toolPaths.js',
  'extension/dist/views/espIdfInspector.js',
  'extension/dist/views/espIdfInspectorHtml.js',
  'extension/dist/physical/advPinMap.js',
  'extension/dist/views/advPinMapHtml.js',
  'extension/dist/views/advPinMapPanel.js',
  'extension/dist/views/advPinMapScript.js',
  'extension/dist/core/diagnosticReport.js',
  'extension/dist/views/diagnosticReportHtml.js',
  'extension/dist/views/diagnosticReportPanel.js',
  'extension/dist/views/panelMessages.js',
  'extension/dist/serial/serialMonitor.js',
  'extension/dist/serial/serialAnalyzer.js',
  'extension/dist/views/serialAnalyzerPanel.js',
  'extension/dist/views/serialAnalyzerHtml.js',
  'extension/dist/serial/serialSession.js',
  'extension/dist/serial/serialTransport.js',
  'extension/dist/workspace/projectDetection.js',
  'extension/dist/workspace/localMarkers.js',
  'extension/dist/views/projectTree.js',
  'extension/dist/views/setupHtml.js',
  'extension/dist/views/setupWizard.js',
  'extension/dist/views/htmlEscape.js',
  'extension/dist/views/physicalLab.js',
  'extension/dist/views/physicalLabHtml.js',
  'extension/dist/views/physicalLabScript.js',
  'extension/dist/physical/checklist.js',
  'extension/dist/physical/esptoolPlan.js',
  'extension/dist/physical/esptoolTransport.js',
  'extension/dist/physical/flashArchive.js',
  'extension/dist/physical/flashLab.js',
  'extension/dist/physical/flashWorkflow.js',
  'extension/dist/physical/exportReport.js',
  'extension/dist/setup/artifact.js',
  'extension/dist/setup/preflight.js',
  'extension/dist/setup/toolInventory.js',
  'extension/dist/views/simulatorPreview.js',
  'extension/dist/views/previewHtml.js',
  'extension/dist/core/appearance.js',
  'extension/dist/core/buildTypes.js',
  'extension/dist/build/buildPlan.js',
  'extension/dist/build/sdkImage.js',
  'extension/dist/build/buildResults.js',
  'extension/dist/build/buildCenter.js',
  'extension/dist/build/firmwareHistory.js',
  'extension/dist/build/ciCandidate.js',
  'extension/dist/build/firmwareArchive.js',
  'extension/dist/build/firmwareComparison.js',
  'extension/dist/build/memorySections.js',
  'extension/dist/build/recoveryPackage.js',
  'extension/dist/views/recoveryManager.js',
  'extension/dist/views/recoveryPackageHtml.js',
  'extension/dist/views/memoryAnalyzer.js',
  'extension/dist/views/memoryAnalyzerHtml.js',
  'extension/dist/views/firmwareComparisonHtml.js',
  'extension/dist/build/buildSource.js',
  'extension/dist/views/firmwareManager.js',
  'extension/dist/views/buildTreeItems.js',
  'extension/dist/views/appearanceStyles.js',
  'extension/dist/views/previewScript.js',
  'extension/dist/simulator/bridgeProtocol.js',
  'extension/dist/simulator/visualRegression.js',
  'extension/dist/simulator/diagnostics.js',
  'extension/dist/simulator/energy.js',
  'extension/dist/simulator/standbyRun.js',
  'extension/dist/simulator/performance.js',
  'extension/dist/simulator/storage.js',
  'extension/dist/simulator/storageFileRun.js',
  'extension/dist/simulator/bridgeSession.js',
  'extension/dist/simulator/testReplay.js',
  'extension/dist/simulator/regressionSuite.js',
  'extension/dist/simulator/desktopSimulator.js',
  'extension/dist/simulator/simulatorCommands.js',
];
for (const path of Object.keys(zip)) {
  console.log(path);
  assert.ok(required.includes(path), 'Unexpected VSIX entry: ' + path);
}
for (const path of required) {
  assert.ok(zip[path], 'Missing VSIX entry: ' + path);
  if (
    path.startsWith('extension/dist/') ||
    path.startsWith('extension/media/')
  ) {
    assert.deepEqual(
      Buffer.from(zip[path]),
      readFileSync(path.slice('extension/'.length)),
    );
  }
}
const manifest = JSON.parse(strFromU8(zip['extension/package.json']));
assert.equal(manifest.main, './dist/extension.js');
