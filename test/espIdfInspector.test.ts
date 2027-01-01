import {
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';
import * as vscode from 'vscode';

import { FirmwareHistory } from '../src/build/firmwareHistory';
import { openEspIdfInspector } from '../src/views/espIdfInspector';
import { espIdfInspectorHtml } from '../src/views/espIdfInspectorHtml';
import { inspectEspIdf } from '../src/workspace/espIdfSources';
import { createdPanels } from './support/api';

vi.mock('vscode', async () => (await import('./support/api.js')).editorApi());
let root: string | undefined;
afterEach(async () => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  createdPanels.length = 0;
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
});

async function fixture() {
  root = await mkdtemp(join(await realpath(tmpdir()), 'basalt-idf-fixture-'));
  const firmware = join(root, 'firmware', 'cardputer-adv');
  await mkdir(firmware, { recursive: true });
  await mkdir(join(root, 'tools'));
  await writeFile(join(root, 'CMakeLists.txt'), 'project(BasaltOS)');
  await writeFile(
    join(root, 'CMakePresets.json'),
    '{"configurePresets":[{"name":"desktop-debug"}]}',
  );
  await writeFile(
    join(firmware, 'sdkconfig.defaults'),
    'CONFIG_ESP_MAIN_TASK_STACK_SIZE=16384\nCONFIG_FATFS_LFN_STACK=y\n',
  );
  await writeFile(
    join(firmware, 'sdkconfig'),
    'CONFIG_BASALT_SD_SMOKE=y\nCONFIG_BASALT_BATTERY_MV=y\nCONFIG_IGNORED_SECRET="not-for-webview"',
  );
  return { root, firmware };
}

it('reads fixed sources and labels local generated config as unassociated', async () => {
  const { root, firmware } = await fixture();
  const before = await readFile(join(firmware, 'sdkconfig'));
  const evidence = await inspectEspIdf(root);
  expect(evidence.defaults?.CONFIG_ESP_MAIN_TASK_STACK_SIZE).toBe('16384');
  expect(evidence.generated?.CONFIG_BASALT_SD_SMOKE).toBe('y');
  expect(evidence.profiles).toEqual({});
  const html = espIdfInspectorHtml(evidence, {});
  expect(html).toContain('Local sdkconfig (unassociated)');
  expect(html).toContain('smoke mode');
  expect(html).toContain('N/D');
  expect(html).not.toContain('not-for-webview');
  expect(html).toContain("default-src 'none'");
  expect(html).not.toContain('<script');
  expect(await readFile(join(firmware, 'sdkconfig'))).toEqual(before);
});

it('rejects symlinked paths, malformed and oversized input', async () => {
  const { root, firmware } = await fixture();
  await writeFile(join(firmware, 'sdkconfig.defaults'), 'x'.repeat(262145));
  await writeFile(
    join(firmware, 'sdkconfig'),
    'CONFIG_BASALT_SD_SMOKE=y\nCONFIG_BASALT_SD_SMOKE=n',
  );
  let evidence = await inspectEspIdf(root);
  expect(evidence.defaults).toBeUndefined();
  expect(evidence.generated).toBeUndefined();
  await rm(join(firmware, 'sdkconfig'));
  // Directory link/junction is feasible on Windows without elevated Developer Mode.
  await rm(join(root, 'firmware'), { recursive: true });
  await mkdir(join(root, 'linked', 'cardputer-adv'), { recursive: true });
  await writeFile(
    join(root, 'linked', 'cardputer-adv', 'sdkconfig.defaults'),
    'CONFIG_BASALT_SD_SMOKE=y',
  );
  await symlink(join(root, 'linked'), join(root, 'firmware'), 'junction');
  evidence = await inspectEspIdf(root);
  expect(evidence.defaults).toBeUndefined();
});

it('opens one script-free panel on explicit command, with no build or workstation changes', async () => {
  const { root } = await fixture();
  vi.spyOn(vscode.workspace, 'workspaceFolders', 'get').mockReturnValue([
    { name: 'fixture', uri: vscode.Uri.file(root), index: 0 },
  ]);
  const history = new FirmwareHistory();
  history.add(
    {
      project: vscode.Uri.file(root).toString(),
      name: 'test',
      operation: 'interactive',
      status: 'passed',
      config: { CONFIG_BASALT_SD_SMOKE: 'n' },
    },
    1,
  );
  await openEspIdfInspector(history);
  expect(createdPanels[0]?.webview.html).toContain(
    'Last successful build evidence',
  );
  expect(createdPanels[0]?.webview.html).toContain('1970-01-01T00:00:00.001Z');
  expect(vscode.window.createWebviewPanel).toHaveBeenCalledWith(
    'basaltStudio.espIdfInspector',
    'ESP-IDF configuration inspector',
    1,
    { enableScripts: false, localResourceRoots: [] },
  );
  expect(vscode.tasks.executeTask).not.toHaveBeenCalled();
  vi.spyOn(vscode.workspace, 'isTrusted', 'get').mockReturnValue(false);
  await openEspIdfInspector(history);
  expect(createdPanels).toHaveLength(1);
});
