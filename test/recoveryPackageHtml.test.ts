import { expect, it } from 'vitest';

import { recoveryHtml } from '../src/views/recoveryPackageHtml';

it('displays application-only N/D without presenting old build as recovery package', () => {
  const html = recoveryHtml({ state: 'unavailable' });
  expect(html).toContain('N/D');
  expect(html).toContain('Application BIN only');
  expect(html).toContain('Export blocked');
  expect(html).not.toContain('0x10000');
});
it('shows invalid data as blocked instead of verified', () => {
  const html = recoveryHtml({ state: 'invalid' });
  expect(html).toContain('Integrity check failed');
  expect(html).toContain('Export blocked');
});
