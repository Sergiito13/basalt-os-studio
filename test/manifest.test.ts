import { readFileSync } from 'node:fs';

import { expect, it } from 'vitest';

import { restrictedManifest } from './support/manifest';

it('keeps the extension dormant and disabled in untrusted workspaces', () => {
  const manifest: unknown = JSON.parse(readFileSync('package.json', 'utf8'));
  expect(manifest).toMatchObject(restrictedManifest);
  expect(manifest).not.toHaveProperty('contributes');
});
