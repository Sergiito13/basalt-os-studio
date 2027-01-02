import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareArchive } from '../src/build/firmwareArchive';
import { FirmwareHistory } from '../src/build/firmwareHistory';
import { DiagnosticReportPanel } from '../src/views/diagnosticReportPanel';
import { createdPanels } from './support/api';
import { budget, image } from './support/firmware';
vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
});
it('opens only after explicit selection, previews evidence and exports a new file without hardware, then invalidates stale events', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-report-'));
  const archive = new FirmwareArchive(undefined);
  const verify = vi.spyOn(archive, 'verify');
  const collect = vi.fn(() => []);
  const simulator = vi.fn(() => undefined);
  const physical = vi.fn(() => undefined);
  const flash = vi.fn(() => Promise.resolve([]));
  const report = new DiagnosticReportPanel(
    archive,
    new FirmwareHistory(),
    collect,
    simulator,
    physical,
    {
      profile: () => Promise.resolve('diagnostics'),
      sections: () => Promise.resolve(['build']),
      firmware: () => Promise.resolve(undefined),
    },
    flash,
  );
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'SECRET', uri: vscode.Uri.file(root), index: 0 },
    ]);
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
    await report.open();
    expect(createdPanels).toHaveLength(0);
    vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(true);
    await report.open();
    expect(createdPanels).toHaveLength(1);
    const panel = createdPanels[0];
    if (!panel) throw Error('Missing panel');
    expect(panel.webview.html).toContain('Diagnostic report');
    expect(panel.webview.html).not.toContain('SECRET');
    expect(panel.webview.html).toContain('Build and host tests');
    expect(collect).toHaveBeenCalledOnce();
    expect(verify).not.toHaveBeenCalled();
    expect(simulator).not.toHaveBeenCalled();
    expect(physical).not.toHaveBeenCalled();
    expect(flash).not.toHaveBeenCalled();
    const path = join(root, 'diagnostic.txt');
    vi.mocked(vscode.window.showSaveDialog).mockResolvedValue(
      vscode.Uri.file(path),
    );
    panel.message({ type: 'export', path: 'SECRET' });
    expect(vscode.window.showSaveDialog).not.toHaveBeenCalled();
    panel.message({ type: 'export' });
    await vi.waitFor(async () =>
      expect(await readFile(path, 'utf8')).toContain('Diagnostic report'),
    );
    const previous = await readFile(path, 'utf8');
    panel.message({ type: 'export' });
    await vi.waitFor(() =>
      expect(vscode.window.showWarningMessage).toHaveBeenCalled(),
    );
    expect(await readFile(path, 'utf8')).toBe(previous);
    report.workspaceChanged();
    expect(panel.dispose).toHaveBeenCalled();
    panel.message({ type: 'export' });
    expect(vscode.window.showSaveDialog).toHaveBeenCalledTimes(2);
  } finally {
    report.dispose();
    await rm(root, { recursive: true, force: true });
  }
});

it('rehashes only the selected real archive entry; a changed BIN cannot be reported verified', async () => {
  const root = await mkdtemp(join(tmpdir(), 'bsst-report-archive-'));
  const project = vscode.Uri.file(root);
  const archive = new FirmwareArchive(join(root, 'storage'));
  const report = new DiagnosticReportPanel(
    archive,
    new FirmwareHistory(),
    () => [],
    () => undefined,
    () => undefined,
    {
      profile: () => Promise.resolve('diagnostics'),
      sections: () => Promise.resolve(['firmware']),
      firmware: (entries) => Promise.resolve(entries[0]),
    },
  );
  try {
    await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
    await writeFile(
      join(root, 'CMakePresets.json'),
      '{"configurePresets":[{"name":"desktop-debug"}]}',
    );
    vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
      { name: 'fixture', uri: project, index: 0 },
    ]);
    const result = join(root, 'result');
    await mkdir(result);
    const bytes = image();
    await writeFile(join(result, 'application.bin'), bytes);
    await archive.capture({
      project: project.toString(),
      profile: 'diagnostics',
      result,
      firmware: budget(bytes),
    });
    await archive.capture({
      project: project.toString(),
      profile: 'smoke',
      result,
      firmware: budget(bytes),
    });
    const selected = (await archive.list(project.toString())).entries.find(
      (e) => e.profile === 'diagnostics',
    );
    if (!selected) throw Error('Missing fixture');
    const verification = await archive.verify(project.toString(), selected);
    if (verification.state !== 'verified')
      throw Error('Invalid synthetic fixture');
    const spy = vi.spyOn(archive, 'verify');
    await report.open();
    expect(spy).toHaveBeenCalledOnce();
    expect(spy.mock.calls[0]?.[1].profile).toBe('diagnostics');
    expect(createdPanels[0]?.webview.html).toContain('Verified at');
    expect(createdPanels[0]?.webview.html).toContain(selected.sha256);
    report.workspaceChanged();
    await writeFile(verification.path, Buffer.alloc(64));
    await report.open();
    expect(createdPanels[1]?.webview.html).toContain(
      'Invalid or unavailable at',
    );
    expect(createdPanels[1]?.webview.html).not.toContain('Verified at');
    expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  } finally {
    report.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
