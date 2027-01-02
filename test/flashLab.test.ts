import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, expect, it, vi } from 'vitest';

import { FirmwareArchive } from '../src/build/firmwareArchive';
import { FlashLab } from '../src/physical/flashLab';
import type {
  FlashEnvironment,
  FlashResult,
} from '../src/physical/flashWorkflow';
import type { SerialMonitor } from '../src/serial/serialMonitor';

const mocked = vi.hoisted(() => ({
  trusted: true,
  remote: undefined as string | undefined,
  pick: vi.fn<() => Promise<string | undefined>>(),
  file: vi.fn<
    () => Promise<readonly { scheme: string; fsPath: string }[] | undefined>
  >(),
  warning: vi.fn<() => Promise<string | undefined>>(),
  info: vi.fn(),
  error: vi.fn(),
  progress: vi.fn(),
  reserve: vi.fn(),
  select: vi.fn(),
  release: vi.fn(),
  serialRelease: vi.fn(),
  reserveFlash: vi.fn(),
  captureBoot: vi.fn(),
  ports: vi.fn<() => Promise<string[]>>(),
  tool: vi.fn(),
  identify: vi.fn(),
  record: vi.fn(),
  close: vi.fn(),
  run: vi.fn<
    (environment: FlashEnvironment, target: unknown) => Promise<FlashResult>
  >(),
}));
vi.mock('vscode', () => ({
  get workspace() {
    return { isTrusted: mocked.trusted };
  },
  get env() {
    return { remoteName: mocked.remote };
  },
  window: {
    showQuickPick: mocked.pick,
    showOpenDialog: mocked.file,
    showWarningMessage: mocked.warning,
    showErrorMessage: mocked.error,
    showInformationMessage: mocked.info,
    withProgress: (
      _options: unknown,
      run: (progress: {
        report: typeof mocked.progress;
      }) => Promise<FlashResult>,
    ) => run({ report: mocked.progress }),
  },
  ProgressLocation: { Notification: 1 },
  commands: { registerCommand: vi.fn() },
}));
vi.mock('../src/simulator/simulatorCommands', () => ({
  reserveProject: mocked.reserve,
  selectProject: mocked.select,
  stillOpen: () => true,
}));
vi.mock('../src/serial/serialTransport', () => ({
  listSerialPorts: mocked.ports,
}));
vi.mock('../src/physical/esptoolTransport', () => ({
  selectEsptool: mocked.tool,
  EsptoolTransport: class {
    identify = mocked.identify;
  },
}));
vi.mock('../src/physical/flashArchive', () => ({
  LocalFlashArchive: class {
    journal() {
      return Promise.resolve({ record: mocked.record, close: mocked.close });
    }
  },
}));
vi.mock('../src/physical/flashWorkflow', () => ({
  createFlashTarget: vi.fn(),
  runFlash: mocked.run,
}));
const platform = Object.getOwnPropertyDescriptor(process, 'platform');
let root: string | undefined;
afterEach(async () => {
  if (platform) Object.defineProperty(process, 'platform', platform);
  mocked.trusted = true;
  mocked.remote = undefined;
  vi.resetAllMocks();
  if (root) await rm(root, { recursive: true, force: true });
  root = undefined;
});
async function setup() {
  Object.defineProperty(process, 'platform', {
    configurable: true,
    value: 'win32',
  });
  root = await mkdtemp(join(tmpdir(), 'bsst-flash-panel'));
  mocked.select.mockResolvedValue({
    uri: { fsPath: root, toString: () => 'file:fixture' },
  });
  mocked.reserve.mockResolvedValue({ release: mocked.release });
  mocked.reserveFlash.mockReturnValue(mocked.serialRelease);
  const archive = new FirmwareArchive(undefined);
  const serial = {
    reserveFlash: mocked.reserveFlash,
    captureBoot: mocked.captureBoot,
  } as unknown as SerialMonitor;
  return new FlashLab(archive, serial, root);
}

it('blocks untrusted, remote and busy serial sessions without enumerating ports or selecting tools', async () => {
  const lab = await setup();
  mocked.trusted = false;
  await lab.open();
  mocked.trusted = true;
  mocked.remote = 'remote';
  await lab.open();
  expect(mocked.reserveFlash).not.toHaveBeenCalled();
  mocked.remote = undefined;
  mocked.reserveFlash.mockReturnValue(undefined);
  await lab.open();
  expect(mocked.warning).toHaveBeenCalledWith(
    'Close the serial monitor before opening Flash Lab.',
  );
  expect(mocked.select).not.toHaveBeenCalled();
  expect(mocked.ports).not.toHaveBeenCalled();
  expect(mocked.tool).not.toHaveBeenCalled();
});
it('cancels selection with no hardware and releases both leases', async () => {
  const lab = await setup();
  mocked.pick.mockResolvedValue(undefined);
  await lab.open();
  expect(mocked.release).toHaveBeenCalledOnce();
  expect(mocked.serialRelease).toHaveBeenCalledOnce();
  expect(mocked.file).not.toHaveBeenCalled();
  expect(mocked.ports).not.toHaveBeenCalled();
  expect(mocked.run).not.toHaveBeenCalled();
});
it('retains the serial reservation after an uncertain mocked write and blocks retries', async () => {
  const lab = await setup();
  mocked.pick
    .mockResolvedValueOnce('Restore factory backup')
    .mockResolvedValueOnce('COM3');
  mocked.file.mockResolvedValue([
    { scheme: 'file', fsPath: join(root!, 'esptool.exe') },
  ]);
  mocked.ports.mockResolvedValue(['COM3']);
  mocked.warning.mockResolvedValueOnce('Inspect selected port');
  mocked.tool.mockResolvedValue({ run: vi.fn() });
  mocked.run.mockResolvedValue('uncertain');
  await lab.open();
  expect(mocked.run).toHaveBeenCalledOnce();
  expect(mocked.close).toHaveBeenCalledOnce();
  expect(mocked.release).toHaveBeenCalledOnce();
  expect(mocked.serialRelease).not.toHaveBeenCalled();
  expect(mocked.captureBoot).not.toHaveBeenCalled();
  await lab.open();
  expect(mocked.run).toHaveBeenCalledOnce();
  expect(mocked.reserveFlash).toHaveBeenCalledOnce();
});
