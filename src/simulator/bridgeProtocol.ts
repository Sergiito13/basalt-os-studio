import { type Appearance, isAppearance } from '../core/appearance';

export const frameBytes = 240 * 135 * 2;
const header = Buffer.from([66, 83, 70, 49, 240, 0, 135, 0]);
export type PreviewAction =
  | { type: 'ready' | 'start' | 'stop' | 'restart' }
  | { type: 'key'; code: number }
  | { type: 'appearance'; appearance: Appearance };

export function isKey(code: unknown): code is number {
  return (
    typeof code === 'number' &&
    Number.isInteger(code) &&
    ([8, 9, 13, 27].includes(code) ||
      (code >= 32 && code <= 126) ||
      (code >= 128 && code <= 134))
  );
}

function control(
  type: unknown,
): type is 'ready' | 'start' | 'stop' | 'restart' {
  return (
    type === 'ready' ||
    type === 'start' ||
    type === 'stop' ||
    type === 'restart'
  );
}

function keyAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 && 'code' in value && isKey(value.code)
    ? { type: 'key', code: value.code }
    : undefined;
}

function appearanceAction(value: object): PreviewAction | undefined {
  return Object.keys(value).length === 2 &&
    'appearance' in value &&
    isAppearance(value.appearance)
    ? { type: 'appearance', appearance: value.appearance }
    : undefined;
}

export function previewAction(value: unknown): PreviewAction | undefined {
  if (!value || typeof value !== 'object' || !('type' in value))
    return undefined;
  if (control(value.type))
    return Object.keys(value).length === 1 ? { type: value.type } : undefined;
  if (value.type === 'appearance') return appearanceAction(value);
  return value.type === 'key' ? keyAction(value) : undefined;
}

/** Fixed-size accumulator. Multiple/oversized frames are protocol failures. */
export class FrameReader {
  private readonly data = Buffer.alloc(header.length + frameBytes);
  private used = 0;
  push(chunk: Buffer): string | undefined {
    if (chunk.length > this.data.length - this.used)
      throw new Error('Oversized simulator frame');
    chunk.copy(this.data, this.used);
    this.used += chunk.length;
    if (this.used !== this.data.length) return undefined;
    if (!this.data.subarray(0, header.length).equals(header))
      throw new Error('Unsupported simulator frame');
    this.used = 0;
    return this.data.subarray(header.length).toString('base64');
  }
}
