export const appearances = {
  adv: 'Cardputer ADV',
  classic: 'Cardputer Classic',
  zero: 'Cardputer Zero',
  screen: 'Screen only',
} as const;

export type Appearance = keyof typeof appearances;
export const defaultAppearance: Appearance = 'adv';
export const appearanceStorageKey = 'simulatorAppearance';

export function isAppearance(value: unknown): value is Appearance {
  return typeof value === 'string' && Object.hasOwn(appearances, value);
}

export function normalizeAppearance(value: unknown): Appearance {
  return isAppearance(value) ? value : defaultAppearance;
}

/** Immediate visual preference; persist writes in order, even after a failure. */
export class AppearancePreference {
  private selected: Appearance;
  private pending: Promise<void> = Promise.resolve();

  constructor(
    read: () => unknown,
    private readonly write: (appearance: Appearance) => PromiseLike<void>,
  ) {
    this.selected = normalizeAppearance(read());
  }

  get value(): Appearance {
    return this.selected;
  }

  set(appearance: Appearance): Promise<void> {
    if (appearance === this.selected) return Promise.resolve();
    this.selected = appearance;
    const saved = this.pending.then(() => this.write(appearance));
    // Keep the queue usable; the caller receives the original rejection.
    this.pending = saved.catch(() => undefined);
    return saved;
  }
}
