import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareHistory } from '../src/build/firmwareHistory';
import { openMemoryAnalyzer } from '../src/views/memoryAnalyzer';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});

it('opens a read-only report through profile selection, scoped to selected local workspace', async () => {
  const root = await mkdtemp(
    join(await realpath(tmpdir()), 'memory-analyzer-fixture-'),
  );
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    const uri = vscode.Uri.file(root);
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'demo', uri, index: 0 },
    ]);
    const history = new FirmwareHistory();
    history.add(
      {
        name: 'demo',
        project: uri.toString(),
        operation: 'interactive',
        status: 'passed',
        firmware: { image: 70, capacity: 100, remaining: 30, minimum: 10 },
      },
      1,
    );
    history.add(
      {
        name: 'elsewhere',
        project: 'other',
        operation: 'interactive',
        status: 'passed',
        firmware: { image: 50, capacity: 100, remaining: 50, minimum: 10 },
      },
      2,
    );
    const records = [
      {
        name: 'demo',
        project: uri.toString(),
        operation: 'interactive' as const,
        status: 'running' as const,
      },
    ];
    await openMemoryAnalyzer(history, records, () =>
      Promise.resolve('interactive'),
    );
    expect(createdPanels[0]?.webview.html).toContain('Build running');
    expect(createdPanels[0]?.webview.html).toContain('70 B');
    expect(createdPanels[0]?.webview.html).not.toContain('50 B');
    expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
      'basaltStudio.memoryAnalyzer',
      'Memory and partitions',
      1,
      { enableScripts: false, localResourceRoots: [] },
    );
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
    await openMemoryAnalyzer(history, records, () =>
      Promise.resolve(undefined),
    );
    expect(createdPanels).toHaveLength(1);
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
    await openMemoryAnalyzer(history, records, () =>
      Promise.resolve('interactive'),
    );
    expect(createdPanels).toHaveLength(1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
