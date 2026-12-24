import { StringDecoder } from 'node:string_decoder';

import {
  isSerialPort,
  openSerialPort,
  type SerialChild,
} from './serialTransport';

export type SerialState =
  'disconnected' | 'connecting' | 'connected' | 'disconnecting' | 'error';
export const serialLimit = 16384;
type Launch = (port: string) => SerialChild;

export class SerialSession {
  private child: SerialChild | undefined;
  private connectDeadline: ReturnType<typeof setTimeout> | undefined;
  private refresh: ReturnType<typeof setTimeout> | undefined;
  private current: SerialState = 'disconnected';
  private decoder = new StringDecoder('utf8');
  private text = '';
  private handshake = '';
  constructor(
    private readonly status: (state: SerialState) => void,
    private readonly render: (text: string) => void,
    private readonly launch: Launch = openSerialPort,
  ) {}
  get state(): SerialState {
    return this.current;
  }
  private change(state: SerialState): void {
    this.current = state;
    this.status(state);
  }
  connect(port: string): void {
    if (this.child || !isSerialPort(port)) return;
    this.text = '';
    this.render(this.text);
    this.decoder = new StringDecoder('utf8');
    this.handshake = '';
    this.change('connecting');
    let child: SerialChild;
    try {
      child = this.launch(port);
    } catch {
      this.change('error');
      return;
    }
    this.child = child;
    this.connectDeadline = setTimeout(() => this.fail(child), 5000);
    child.once('error', () => this.fail(child));
    child.once('close', () => this.closed(child));
    child.stdout.on('data', (data: Buffer) => this.receive(child, data));
    child.stderr.on('data', (data: Buffer) => this.control(child, data));
  }
  disconnect(): void {
    if (!this.child || this.current === 'disconnecting') return;
    this.change('disconnecting');
    this.clear();
    this.child.kill();
  }
  private clear(): void {
    clearTimeout(this.connectDeadline);
    clearTimeout(this.refresh);
    this.refresh = undefined;
  }
  private closed(child: SerialChild): void {
    if (this.child !== child) return;
    const disconnected = this.current === 'disconnecting';
    this.clear();
    this.child = undefined;
    this.render(this.text);
    this.change(disconnected ? 'disconnected' : 'error');
  }
  private fail(child: SerialChild): void {
    if (
      this.child !== child ||
      this.current === 'error' ||
      this.current === 'disconnecting'
    )
      return;
    this.change('error');
    this.clear();
    child.kill();
  }
  private control(child: SerialChild, data: Buffer): void {
    if (this.child !== child || this.current !== 'connecting') return;
    this.handshake += data.toString('ascii');
    if (this.handshake.length > 64) return this.fail(child);
    if (!this.handshake.endsWith('\n')) return;
    if (this.handshake.trim() !== 'OPEN') return this.fail(child);
    clearTimeout(this.connectDeadline);
    this.change('connected');
  }
  private receive(child: SerialChild, data: Buffer): void {
    if (
      this.child !== child ||
      !['connecting', 'connected'].includes(this.current)
    )
      return;
    // Keep an in-memory tail; inert text only, no ANSI escape interpretation.
    const decoded = this.decoder.write(data);
    this.text = (this.text + decoded.replace(/[^\P{Cc}\r\n\t]/gu, '')).slice(
      -serialLimit,
    );
    this.refresh ??= setTimeout(() => {
      this.refresh = undefined;
      if (this.child === child) this.render(this.text);
    }, 200);
  }
}
