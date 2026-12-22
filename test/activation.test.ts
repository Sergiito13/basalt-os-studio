import { expect, it, vi } from 'vitest';

import { activate } from '../src/extension';
vi.mock('vscode', async () =>
  (await import('./support/api.js')).unexpectedApi(),
);
it('loads and activates without touching the editor or registering services', () => {
  expect(activate).not.toThrow();
});
