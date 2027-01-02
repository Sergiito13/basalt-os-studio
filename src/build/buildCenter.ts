import { randomUUID } from 'node:crypto';

import * as vscode from 'vscode';

import {
  type BuildOperation,
  type BuildRecord,
  type BuildStatus,
  buildTaskType,
  firmwareProfiles,
  isFirmwareProfile,
} from '../core/buildTypes';
import { studioIds } from '../core/studioIds';
import {
  type ProjectReservation,
  recognized,
  reserveProject,
  selectProject,
  stillOpen,
} from '../simulator/simulatorCommands';
import { sdkPinStillMatches } from '../workspace/sdkPin';
import { type BuildPlan, planBuild } from './buildPlan';
import {
  cleanupResult,
  readConfigEvidence,
  readDiramMetrics,
  readFirmwareMetrics,
  readMemorySections,
  readTestMetrics,
} from './buildResults';
import { type BuildSource, observeSource } from './buildSource';
import type { FirmwareArchive } from './firmwareArchive';
import { FirmwareHistory } from './firmwareHistory';
import { consistentMemorySections } from './memorySections';

type Run = {
  id: string;
  folder: vscode.WorkspaceFolder;
  operation: BuildOperation;
  lease: ProjectReservation;
  result?: string;
  execution?: vscode.TaskExecution;
  cancelled?: boolean;
  source?: BuildSource;
};

export class BuildCenter implements vscode.Disposable {
  private readonly runs = new Map<string, Run>();
  private readonly results = new Map<string, BuildRecord>();
  private readonly listeners: vscode.Disposable[];
  private disposed = false;

  constructor(
    private readonly refresh: () => void,
    private readonly previewActive: (folder: vscode.WorkspaceFolder) => boolean,
    private readonly planner = planBuild,
    private readonly pickProfile: () => PromiseLike<string | undefined> = () =>
      vscode.window.showQuickPick([...firmwareProfiles], {
        placeHolder: 'Choose offline Cardputer ADV build profile',
      }),
    private readonly history = new FirmwareHistory(),
    private readonly archive?: FirmwareArchive,
    private readonly source = observeSource,
  ) {
    this.listeners = [
      vscode.tasks.onDidEndTaskProcess(({ execution, exitCode }) => {
        const run = this.find(execution);
        if (run)
          void this.finish(
            run,
            run.cancelled || exitCode === undefined
              ? 'cancelled'
              : exitCode === 0
                ? 'passed'
                : 'failed',
            exitCode,
          );
      }),
      vscode.tasks.onDidEndTask(({ execution }) => {
        // A task cancelled before the process starts has no process-exit event.
        const run = this.find(execution);
        if (run)
          setTimeout(() => {
            if (this.runs.has(run.id)) void this.finish(run, 'cancelled');
          }, 0);
      }),
    ];
  }

  commands(): vscode.Disposable[] {
    return [
      vscode.commands.registerCommand(studioIds.buildFirmware, () =>
        this.firmware(),
      ),
      vscode.commands.registerCommand(studioIds.cancelFirmware, () =>
        this.cancelFirmware(),
      ),
      vscode.commands.registerCommand(studioIds.clearFirmwareHistory, () =>
        this.clearHistory(),
      ),
      vscode.commands.registerCommand(studioIds.buildHost, () =>
        this.host('hostBuild'),
      ),
      vscode.commands.registerCommand(studioIds.runHostTests, () =>
        this.host('hostTests'),
      ),
    ];
  }

  records(): readonly BuildRecord[] {
    return [...this.results.values()];
  }

  async host(operation: 'hostBuild' | 'hostTests'): Promise<void> {
    if (!vscode.workspace.isTrusted || this.disposed) return;
    const folder = await selectProject();
    if (folder) await this.start(folder, operation);
  }

  async firmware(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.disposed) return;
    const folder = await selectProject();
    if (!folder) return;
    const profile = await this.pickProfile();
    if (isFirmwareProfile(profile)) await this.start(folder, profile);
  }

  async cancelFirmware(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.disposed) return;
    const folder = await selectProject();
    if (!folder) return;
    for (const run of this.runs.values()) {
      if (
        run.folder.uri.toString() !== folder.uri.toString() ||
        !isFirmwareProfile(run.operation)
      )
        continue;
      run.cancelled = true;
      this.requestTermination(run);
    }
  }

  async clearHistory(): Promise<void> {
    if (!vscode.workspace.isTrusted || this.disposed) return;
    const folder = await selectProject();
    if (!folder) return;
    const choice = await vscode.window.showWarningMessage(
      'Clear firmware history for ' + folder.name + '?',
      { modal: true },
      { title: 'Clear' },
    );
    if (choice?.title !== 'Clear' || !stillOpen(folder)) return;
    this.history.clear(folder.uri.toString());
    this.refresh();
  }

  private requestTermination(run: Run): void {
    if (!run.execution) return;
    try {
      run.execution.terminate();
    } catch {
      // A cancellation request is not an exit confirmation. Keep the reservation.
      if (!this.disposed)
        void vscode.window.showWarningMessage(
          'Could not confirm termination of the local Studio task. The project remains reserved until the task ends.',
        );
    }
  }

  private find(execution: vscode.TaskExecution): Run | undefined {
    const definition = execution.task.definition;
    if (definition.type !== buildTaskType || typeof definition.run !== 'string')
      return undefined;
    const run = this.runs.get(definition.run);
    return run &&
      definition.project === run.folder.uri.toString() &&
      definition.operation === run.operation
      ? run
      : undefined;
  }

  private record(
    run: Run,
    status: BuildStatus,
    details: Omit<
      Partial<BuildRecord>,
      'project' | 'name' | 'operation' | 'status'
    > = {},
  ): void {
    if (this.disposed || !stillOpen(run.folder)) return;
    const project = run.folder.uri.toString();
    const record: BuildRecord = {
      project,
      name: run.folder.name,
      operation: run.operation,
      status,
      observedAt: Date.now(),
      ...details,
    };
    this.results.set(project + ':' + run.operation, record);
    if (status !== 'running') this.history.add(record);
    this.refresh();
  }

  private stillAllowed(folder: vscode.WorkspaceFolder): boolean {
    return !this.disposed && stillOpen(folder) && !this.previewActive(folder);
  }

  private cancelled(run: Run): boolean {
    return run.cancelled === true || !this.stillAllowed(run.folder);
  }
  private async acquire(
    folder: vscode.WorkspaceFolder,
  ): Promise<ProjectReservation | undefined> {
    if (!stillOpen(folder) || !(await recognized(folder))) return undefined;
    const lease = this.stillAllowed(folder)
      ? await reserveProject(folder)
      : undefined;
    if (lease && this.stillAllowed(folder)) return lease;
    lease?.release();
    void vscode.window.showWarningMessage(
      'Stop the current Studio task or embedded simulator before building or testing.',
    );
    return undefined;
  }

  private async start(
    folder: vscode.WorkspaceFolder,
    operation: BuildOperation,
  ): Promise<void> {
    const lease = await this.acquire(folder);
    if (!lease) return;
    const run: Run = { id: randomUUID(), folder, operation, lease };
    this.runs.set(run.id, run);
    this.record(run, 'running');
    try {
      const plan = await this.planner(
        folder.uri.fsPath,
        process.platform,
        operation,
      );

      if (plan.kind !== 'ready') {
        await this.finish(
          run,
          run.cancelled ? 'cancelled' : 'unavailable',
          undefined,
          plan.reason,
        );
        return;
      }
      if (plan.result) run.result = plan.result;
      if (this.cancelled(run) || !lease.matches(plan.cwd)) {
        await this.finish(run, 'cancelled');
        return;
      }

      await this.launch(run, plan);
    } catch {
      await this.finish(
        run,
        'unavailable',
        undefined,
        'Could not start the local task. Check the required tools and configure the project.',
      );
    }
  }

  private async observeBuildStart(run: Run, cwd: string): Promise<void> {
    if (!this.archive || !isFirmwareProfile(run.operation)) return;
    const observed = await this.source(cwd);
    if (observed) run.source = observed;
  }

  private async launch(
    run: Run,
    plan: Extract<BuildPlan, { kind: 'ready' }>,
  ): Promise<void> {
    await this.observeBuildStart(run, plan.cwd);
    if (plan.sdk && !(await sdkPinStillMatches(plan.cwd, plan.sdk))) {
      await this.finish(
        run,
        'unavailable',
        undefined,
        'Project SDK pin changed before task launch. Retry explicitly.',
      );
      return;
    }
    if (this.cancelled(run)) {
      await this.finish(run, 'cancelled');
      return;
    }
    const task = new vscode.Task(
      {
        type: buildTaskType,
        project: run.folder.uri.toString(),
        projectKey: run.lease.key,
        operation: run.operation,
        run: run.id,
      },
      run.folder,
      plan.label,
      'BasaltOS Studio',
      new vscode.ProcessExecution(plan.command, plan.args, {
        cwd: plan.cwd,
        ...(plan.env ? { env: plan.env } : {}),
      }),
    );
    const execution = await vscode.tasks.executeTask(task);
    if (!this.runs.has(run.id)) return;
    run.execution = execution;
    if (run.cancelled || !this.stillAllowed(run.folder))
      this.requestTermination(run);
  }

  private async firmwareDetails(folder: string, exitCode: number) {
    const firmware = await readFirmwareMetrics(folder);
    const diram = await readDiramMetrics(folder);
    const config =
      exitCode === 0 ? await readConfigEvidence(folder) : undefined;
    const memory = consistentMemorySections(
      await readMemorySections(folder),
      diram,
    );
    return {
      ...(firmware ? { firmware } : {}),
      ...(diram ? { diram } : {}),
      ...(memory ? { memory } : {}),
      ...(config ? { config } : {}),
    };
  }
  private async details(run: Run, exitCode: number | undefined) {
    if (!run.result || run.cancelled || exitCode === undefined) return {};
    if (isFirmwareProfile(run.operation))
      return this.firmwareDetails(run.result, exitCode);
    const tests = await readTestMetrics(run.result);
    return tests ? { tests } : {};
  }

  private async preserveImage(
    run: Run,
    metrics: Partial<BuildRecord>,
    status: BuildStatus,
  ): Promise<BuildRecord['archive']> {
    if (
      !this.archive ||
      status !== 'passed' ||
      !run.result ||
      !isFirmwareProfile(run.operation) ||
      this.cancelled(run)
    )
      return;
    const after = await this.source(run.folder.uri.fsPath);
    if (this.cancelled(run)) return;
    const saved = await this.archive.capture({
      project: run.folder.uri.toString(),
      profile: run.operation,
      result: run.result,
      firmware: metrics.firmware,
      ...(run.source ? { before: run.source } : {}),
      ...(after ? { after } : {}),
    });
    this.showArchiveOutcome(saved);
    return saved;
  }

  private showArchiveOutcome(saved: string): void {
    if (saved === 'saved' || this.disposed) return;
    void vscode.window.showWarningMessage(
      saved === 'full'
        ? 'Firmware build passed, but the firmware archive is full. Delete an archived BIN explicitly before another build.'
        : 'Firmware build passed, but its application BIN could not be archived or verified.',
    );
  }

  private async finish(
    run: Run,
    status: BuildStatus,
    exitCode?: number,
    reason?: string,
  ): Promise<void> {
    if (!this.runs.delete(run.id)) return;
    try {
      const metrics = await this.details(run, exitCode);
      const archive = await this.preserveImage(run, metrics, status);
      this.record(run, status, {
        ...(exitCode === undefined ? {} : { exitCode }),
        ...(reason ? { reason } : {}),
        ...(archive ? { archive } : {}),
        ...metrics,
      });
    } finally {
      if (run.result) {
        try {
          await cleanupResult(run.result);
        } catch {
          if (!this.disposed)
            void vscode.window.showWarningMessage(
              'Could not remove the isolated Studio result directory.',
            );
        }
      }
      run.lease.release();
      if (this.disposed && this.runs.size === 0) this.closeListeners();
    }
  }

  workspaceChanged(): void {
    const projects = new Set(
      (vscode.workspace.workspaceFolders ?? []).map((folder) =>
        folder.uri.toString(),
      ),
    );
    for (const [key, result] of this.results)
      if (!projects.has(result.project)) this.results.delete(key);
    for (const run of this.runs.values())
      if (!stillOpen(run.folder)) this.requestTermination(run);
    this.refresh();
  }

  private closeListeners(): void {
    for (const listener of this.listeners) listener.dispose();
  }

  dispose(): void {
    this.disposed = true;
    this.results.clear();
    // Only terminate tasks started by this center. Their end event performs result cleanup.
    for (const run of this.runs.values()) this.requestTermination(run);
    if (!this.runs.size) this.closeListeners();
  }
}
