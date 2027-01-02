import { lstat, mkdir, realpath } from 'node:fs/promises';
import { join } from 'node:path';

import * as vscode from 'vscode';

import type { FirmwareArchive } from '../build/firmwareArchive';
import { checkoutKey } from '../build/firmwareHistory';
import { studioIds } from '../core/studioIds';
import type { SerialMonitor } from '../serial/serialMonitor';
import { listSerialPorts } from '../serial/serialTransport';
import {
  reserveProject,
  selectProject,
  stillOpen,
} from '../simulator/simulatorCommands';
import { EsptoolTransport, selectEsptool } from './esptoolTransport';
import { LocalFlashArchive } from './flashArchive';
import {
  createFlashTarget,
  type FlashBoard,
  type FlashResult,
  type FlashTarget,
  runFlash,
} from './flashWorkflow';

const identity = (b: FlashBoard) =>
  b.chip + ' | ' + b.port + ' | MAC ' + b.mac + ' | 8 MiB';
const modes = [
  'Inspect board identity',
  'Back up factory flash (no write)',
  'Install archived candidate',
  'Restore factory backup',
  'Restore archived recovery',
] as const;
type Mode = (typeof modes)[number];
type Target = FlashTarget | 'factory' | 'backup';
type Session = {
  active: () => boolean;
  transport: EsptoolTransport;
  store: LocalFlashArchive;
  journal: Awaited<ReturnType<LocalFlashArchive['journal']>>;
};
async function confirmBackup(b: FlashBoard): Promise<boolean> {
  return (
    (await vscode.window.showWarningMessage(
      identity(b) +
        '\nSave a full factory flash backup twice and verify SHA-256? Confirm the original factory firmware is still installed. Backup may contain private NVS data and stays local.',
      { modal: true },
      'Confirm factory state and back up',
    )) === 'Confirm factory state and back up'
  );
}
async function confirmWrite(
  b: FlashBoard,
  t: FlashTarget | 'factory',
  backupHash: string,
): Promise<boolean> {
  const details =
    t === 'factory'
      ? 'Restore complete original flash; current user data will be overwritten.'
      : 'Commit ' +
        t.commit +
        '\nSHA-256 of application: ' +
        t.applicationSha256 +
        '\nWrite bootloader, partition table and application only.\n' +
        t.segments
          .map((s) => '0x' + s.address.toString(16) + ': ' + s.sha256)
          .join('\n');
  return (
    (await vscode.window.showWarningMessage(
      identity(b) +
        '\nBackup SHA-256: ' +
        backupHash +
        '\n' +
        details +
        '\nDo not unplug or swap the board. USB is rechecked, but COM can be reused by the OS.',
      { modal: true },
      'Write verified firmware',
    )) === 'Write verified firmware'
  );
}
export class FlashLab implements vscode.Disposable {
  private running = false;
  private uncertain = false;
  private disposed = false;
  constructor(
    private readonly archive: FirmwareArchive,
    private readonly serial: SerialMonitor,
    private readonly storage?: string,
  ) {}
  command() {
    return vscode.commands.registerCommand(studioIds.flashLab, () =>
      this.open(),
    );
  }
  dispose() {
    this.disposed = true;
  }
  private allowed() {
    return (
      !this.running &&
      !this.uncertain &&
      !this.disposed &&
      vscode.workspace.isTrusted &&
      !vscode.env.remoteName &&
      process.platform === 'win32' &&
      !!this.storage
    );
  }
  private async chooseTarget(
    project: string,
    mode: Mode,
  ): Promise<Target | undefined> {
    if (mode === 'Restore factory backup') return 'factory';
    if (mode === 'Back up factory flash (no write)') return 'backup';
    if (mode === 'Inspect board identity') return;
    const inventory = await this.archive.list(project);
    const selected = await vscode.window.showQuickPick(
      inventory.entries.map((entry) => ({
        label: entry.profile + ' | ' + entry.version,
        detail:
          'Commit ' + (entry.commit ?? 'N/D') + ' | SHA-256 ' + entry.sha256,
        entry,
      })),
      {
        placeHolder:
          'Choose a verified full recovery package (application alone is not sufficient)',
      },
    );
    if (!selected) return;
    if (
      mode === 'Install archived candidate' &&
      selected.entry.source !== 'ci-declared'
    ) {
      void vscode.window.showWarningMessage(
        'Select an imported CI candidate for first installation.',
      );
      return;
    }
    return createFlashTarget(
      await this.archive.recovery(project, selected.entry),
    );
  }
  async open(): Promise<void> {
    if (!this.allowed()) return;
    this.running = true;
    const serialRelease = this.serial.reserveFlash();
    if (!serialRelease) {
      this.running = false;
      void vscode.window.showWarningMessage(
        'Close the serial monitor before opening Flash Lab.',
      );
      return;
    }
    try {
      const folder = await selectProject();
      if (!folder) return;
      const lease = await reserveProject(folder);
      if (!lease) return;
      try {
        await this.run(folder);
      } finally {
        lease.release();
      }
    } catch {
      void vscode.window.showErrorMessage(
        'Flash Lab unavailable or interrupted. Inspect the local journal; never assume a write succeeded.',
      );
    } finally {
      if (!this.uncertain) serialRelease();
      this.running = false;
    }
  }
  private async openSession(
    folder: vscode.WorkspaceFolder,
    active: () => boolean,
  ): Promise<Session | undefined> {
    const selected = await vscode.window.showOpenDialog({
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false,
      filters: { esptool: ['exe'] },
      openLabel: 'Select trusted installed esptool v5 executable',
    });
    const exe = selected?.[0];
    if (!exe || exe.scheme !== 'file' || !active()) return;
    const ports = await listSerialPorts();
    const port = await vscode.window.showQuickPick(ports, {
      placeHolder:
        'Choose the physical COM port. Disconnect other boards first.',
    });
    if (!port || !ports.includes(port) || !active()) return;
    const inspect = await vscode.window.showWarningMessage(
      'Read device identity via esptool on ' +
        port +
        '? It may reset the board to its ROM loader. No flash write.',
      { modal: true },
      'Inspect selected port',
    );
    if (inspect !== 'Inspect selected port' || !active()) return;
    return this.session(folder, active, port, exe.fsPath);
  }
  private async session(
    folder: vscode.WorkspaceFolder,
    active: () => boolean,
    port: string,
    exe: string,
  ): Promise<Session> {
    const root = join(
      this.storage!,
      'flash-project-' + checkoutKey(folder.uri.toString()),
    );
    await mkdir(root, { recursive: true, mode: 0o700 });
    if (
      (await lstat(root)).isSymbolicLink() ||
      (await realpath(root)).toLowerCase() !== root.toLowerCase()
    )
      throw new Error('Unsafe storage');
    const tool = await selectEsptool(exe, folder.uri.fsPath, root);
    const transport = new EsptoolTransport(port, root, tool.run, active),
      store = new LocalFlashArchive(root),
      journal = await store.journal();
    return { active, transport, store, journal };
  }
  private async boot(session: Session, board: FlashBoard) {
    try {
      const received = await this.serial.captureBoot(board.port);
      if (received) {
        await session.journal.record({
          step: 'boot',
          result: 'passed',
          board,
          sha256: await session.journal.saveBoot(received),
        });
        return;
      }
      await session.journal.record({
        step: 'boot',
        result: 'cancelled',
        board,
      });
    } catch {
      await session.journal.record({
        step: 'boot',
        result: 'uncertain',
        board,
      });
    }
  }
  private async program(
    session: Session,
    target: Target,
  ): Promise<FlashResult> {
    return vscode.window.withProgress(
      {
        location: vscode.ProgressLocation.Notification,
        title: 'BasaltOS Flash Lab',
        cancellable: false,
      },
      async (progress) => {
        progress.report({
          message: 'Inspecting device / verifying local backup',
        });
        let board: FlashBoard | undefined;
        const result = await runFlash(
          {
            port: session.transport,
            store: session.store,
            active: session.active,
            record: async (event) => {
              await session.journal.record(event);
              if (event.board) board = event.board;
              progress.report({ message: event.step + ' - ' + event.result });
            },
            confirmBackup,
            confirmWrite,
          },
          target,
        );
        if (
          result === 'verified' &&
          target !== 'backup' &&
          board &&
          session.active()
        )
          await this.boot(session, board);
        return result;
      },
    );
  }
  private showResult(result: FlashResult, target: Target) {
    if (result === 'uncertain') this.uncertain = true;
    if (result === 'verified' && target === 'backup')
      void vscode.window.showInformationMessage(
        'Factory backup saved and SHA-256 verified locally. No flash write.',
      );
    else if (result === 'verified')
      void vscode.window.showInformationMessage(
        'Written ranges SHA-256 verified. First boot is a separate manual observation; see the local journal.',
      );
    else
      void vscode.window.showWarningMessage(
        'Flash result: ' +
          result +
          '. No automatic retry. If uncertain, preserve the backup, ensure esptool and any descendants have stopped, restart Studio, then use explicit recovery.',
      );
  }
  private async run(folder: vscode.WorkspaceFolder) {
    const active = () =>
      !this.disposed && stillOpen(folder) && !vscode.env.remoteName;
    const mode = await vscode.window.showQuickPick([...modes], {
      placeHolder:
        'Select an explicit hardware operation. No automatic writing.',
    });
    if (!mode || !active()) return;
    const target = await this.chooseTarget(folder.uri.toString(), mode as Mode);
    if (mode !== 'Inspect board identity' && !target) {
      void vscode.window.showWarningMessage(
        'No verified full package with exact commit and hashes. No flash operation performed.',
      );
      return;
    }
    const session = await this.openSession(folder, active);
    if (!session) return;
    try {
      if (target) {
        this.showResult(await this.program(session, target), target);
        return;
      }
      const b = await session.transport.identify();
      await session.journal.record({
        step: 'identity',
        result: 'passed',
        board: b,
      });
      await vscode.window.showInformationMessage(
        identity(b) + ' | supported unencrypted ESP32-S3 (not proof of model).',
      );
    } finally {
      await session.journal.close();
    }
  }
}
