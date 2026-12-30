const sequences = {
  vertical: [131, 130, 131, 130, 131, 130],
  horizontal: [129, 128, 129, 128, 129, 128],
} as const;
export type ReplayPreset = keyof typeof sequences;
type ReplayStatus = 'idle' | 'running' | 'completed' | 'cancelled';

/** Fixed navigation only; no recording, printable characters or arbitrary commands. */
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
    if (this.active) return false;
    this.steps = sequences[preset];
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
