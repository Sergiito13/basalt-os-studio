import * as vscode from 'vscode';

import type { FirmwareHistory } from '../build/firmwareHistory';
import { firmwareProfiles } from '../core/buildTypes';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';
import { inspectEspIdf } from '../workspace/espIdfSources';
import { type ConfigHistory, espIdfInspectorHtml } from './espIdfInspectorHtml';

export async function openEspIdfInspector(
  history: FirmwareHistory,
): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = await selectProject();
  if (!folder || !stillOpen(folder)) return;
  const evidence = await inspectEspIdf(folder.uri.fsPath);
  if (!stillOpen(folder)) return;
  const builds: ConfigHistory = {};
  for (const profile of firmwareProfiles) {
    const latest = history
      .list(folder.uri.toString(), profile)
      .find((entry) => entry.status === 'passed');
    if (latest) builds[profile] = latest;
  }
  const panel = vscode.window.createWebviewPanel(
    'basaltStudio.espIdfInspector',
    'ESP-IDF configuration inspector',
    vscode.ViewColumn.One,
    { enableScripts: false, localResourceRoots: [] },
  );
  panel.webview.html = espIdfInspectorHtml(evidence, builds);
}
