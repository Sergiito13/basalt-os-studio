const sequences = {
  vertical: [131, 130, 131, 130, 131, 130],
  horizontal: [129, 128, 129, 128, 129, 128],
} as const;
export type ReplayPreset = keyof typeof sequences;
export function replayPresetSteps(preset: ReplayPreset): readonly number[] {
  return sequences[preset];
}
type ReplayStatus = 'idle' | 'running' | 'completed' | 'cancelled';

export const replayLimit = 24;
export type ReplayDirection = 128 | 129 | 130 | 131;
export const replayStorageKey = 'basaltStudio.testReplay.v1';

/** Validate both untrusted webview input and local persisted data. */
export function replaySteps(value: unknown): ReplayDirection[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > replayLimit)
    return undefined;
  const steps: ReplayDirection[] = [];
  const source: readonly unknown[] = value;
  for (const step of source) {
    if (step !== 128 && step !== 129 && step !== 130 && step !== 131)
      return undefined;
    steps.push(step);
  }
  return steps;
}

export interface ReplayStorage {
  get(key: string): unknown;
  update(key: string, value: unknown): PromiseLike<void>;
}

/** One explicit, workspace-local slot; no names, input history or paths. */
export class ReplaySequenceStore {
  private saving = false;

  constructor(private readonly storage?: ReplayStorage) {}

  get available(): boolean {
    return this.storage !== undefined;
  }

  load(): ReplayDirection[] {
    try {
      const value = this.storage?.get(replayStorageKey);
      if (
        !value ||
        typeof value !== 'object' ||
        Object.keys(value).length !== 2 ||
        !('version' in value) ||
        value.version !== 1 ||
        !('steps' in value)
      )
        return [];
      return replaySteps(value.steps) ?? [];
    } catch {
      return [];
    }
  }

  async save(value: unknown): Promise<boolean> {
    const steps = replaySteps(value);
    if (!this.storage || !steps || this.saving) return false;
    this.saving = true;
    try {
      await this.storage.update(replayStorageKey, { version: 1, steps });
      return true;
    } catch {
      return false;
    } finally {
      this.saving = false;
    }
  }
}

/** Navigation only; no recording, printable characters or arbitrary commands. */
export class TestReplay {
  private steps: readonly number[] = [];
  private status: ReplayStatus = 'idle';
  private completed = 0;
  private pending = false;

  get snapshot() {
    return {
      status: this.status,
      completed: this.completed,
      total: this.steps.length,
    };
  }
  get active(): boolean {
    return this.status === 'running';
  }
  start(preset: ReplayPreset): boolean {
    return this.startCustom(replayPresetSteps(preset));
  }
  startCustom(value: unknown): boolean {
    const steps = replaySteps(value);
    if (this.active || !steps) return false;
    this.steps = steps;
    this.completed = 0;
    this.pending = false;
    this.status = 'running';
    return true;
  }
  next(): number | undefined {
    if (!this.active || this.pending) return undefined;
    this.pending = true;
    return this.steps[this.completed];
  }
  acknowledge(): void {
    if (!this.active || !this.pending) return;
    this.pending = false;
    this.completed++;
    if (this.completed === this.steps.length) this.status = 'completed';
  }
  cancel(): void {
    if (!this.active) return;
    this.pending = false;
    this.status = 'cancelled';
  }
}
