const commands = [
  ...Array<number>(9).fill(1),
  131,
  131,
  131,
  13,
  130,
  130,
  130,
  13,
  131,
  131,
  13,
  1,
  1,
  1,
  1,
  115,
  // Public RAM-only demo key, never a user's credentials.
  115,
  116,
  117,
  100,
  105,
  111,
  13,
] as const;
const black = Buffer.alloc(240 * 135 * 2).toString('base64');
type Status = 'idle' | 'running' | 'passed' | 'failed' | 'cancelled';
type Failure =
  'bridge' | 'reference' | 'selection' | 'dark' | 'idle' | 'wake' | 'resume';
type ObservationId =
  'reference' | 'selection' | 'dark' | 'idle' | 'wake' | 'resume';
interface Observation {
  readonly id: ObservationId;
  readonly ack: number;
}

/** Fixed, RAM-only companion BSF1 sequence. Only a corresponding complete
 * frame proves each requested observation; no power or latency estimation. */
export class StandbyRun {
  private status: Status = 'idle';
  private failure: Failure | undefined;
  private acknowledged = 0;
  private pending = false;
  private reference: string | undefined;
  private battery: string | undefined;
  private observations: Observation[] = [];

  get active(): boolean {
    return this.status === 'running';
  }
  get snapshot() {
    return {
      status: this.status,
      failure: this.failure,
      acknowledged: this.acknowledged,
      total: commands.length,
      observations: this.observations.slice(),
    };
  }
  start(): void {
    this.status = 'running';
    this.failure = undefined;
    this.acknowledged = 0;
    this.pending = false;
    this.reference = undefined;
    this.battery = undefined;
    this.observations = [];
  }
  next(): number | undefined {
    if (!this.active || this.pending) return undefined;
    const code = commands[this.acknowledged];
    if (code !== undefined) this.pending = true;
    return code;
  }
  acknowledge(frame: string): void {
    if (!this.active || !this.pending) return;
    this.pending = false;
    this.acknowledged++;
    this.observe(frame);
  }
  private record(id: ObservationId): void {
    this.observations.push({ id, ack: this.acknowledged });
  }
  private observeSetup(frame: string): void {
    switch (this.acknowledged) {
      case 12:
        if (frame === black) this.fail('reference');
        else {
          this.reference = frame;
          this.record('reference');
        }
        return;
      case 17:
        if (frame === black || frame === this.reference) this.fail('selection');
        else this.battery = frame;
        return;
      case 19:
        if (frame === black || frame === this.battery) this.fail('selection');
        else this.record('selection');
        this.battery = undefined;
        return;
    }
  }
  private observeDarkAndWake(frame: string): void {
    if (this.acknowledged === 20) {
      if (frame !== black) this.fail('dark');
      else this.record('dark');
    } else if (this.acknowledged === 25) {
      if (frame === black || frame === this.reference) this.fail('wake');
      else this.record('wake');
    } else if (frame !== black) this.fail('idle');
    else if (this.acknowledged === 24) this.record('idle');
  }
  private observe(frame: string): void {
    if (this.acknowledged < 20) this.observeSetup(frame);
    else if (this.acknowledged <= 25) this.observeDarkAndWake(frame);
    else if (this.acknowledged === commands.length) {
      if (frame !== this.reference) this.fail('resume');
      else {
        this.record('resume');
        this.finish('passed');
      }
    }
  }
  private finish(status: Status): void {
    this.status = status;
    this.pending = false;
    this.reference = undefined;
    this.battery = undefined;
  }
  cancel(): void {
    if (this.active) this.finish('cancelled');
  }
  fail(reason: Failure): void {
    if (this.active) {
      this.failure = reason;
      this.finish('failed');
    }
  }
}
