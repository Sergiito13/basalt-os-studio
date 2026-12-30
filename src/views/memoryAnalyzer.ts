import * as vscode from 'vscode';

import type { FirmwareHistory } from '../build/firmwareHistory';
import {
  type BuildRecord,
  firmwareProfiles,
  isFirmwareProfile,
} from '../core/buildTypes';
import { selectProject, stillOpen } from '../simulator/simulatorCommands';
import { memoryAnalyzerHtml } from './memoryAnalyzerHtml';

/** Explicit read-only snapshot, no build or device operation. */
export async function openMemoryAnalyzer(
  history: FirmwareHistory,
  records: readonly BuildRecord[],
  pick: () => PromiseLike<string | undefined> = () =>
    vscode.window.showQuickPick([...firmwareProfiles], {
      placeHolder: 'Choose ADV profile for memory analysis',
    }),
): Promise<void> {
  if (!vscode.workspace.isTrusted) return;
  const folder = await selectProject();
  if (!folder || !stillOpen(folder)) return;
  const profile = await pick();
  if (!isFirmwareProfile(profile) || !stillOpen(folder)) return;
  const project = folder.uri.toString();
  const running = records.some(
    (r) =>
      r.project === project &&
      r.operation === profile &&
      r.status === 'running',
  );
  const panel = vscode.window.createWebviewPanel(
    'basaltStudio.memoryAnalyzer',
    'Memory and partitions',
    vscode.ViewColumn.One,
    { enableScripts: false, localResourceRoots: [] },
  );
  panel.webview.html = memoryAnalyzerHtml(
    profile,
    history.list(project, profile),
    running,
  );
}
