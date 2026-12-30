import { expect, it } from 'vitest';

import type { FirmwareEntry } from '../src/build/firmwareArchive';
import { compareFirmware } from '../src/build/firmwareComparison';
import { comparisonHtml } from '../src/views/firmwareComparisonHtml';

const base: FirmwareEntry = {
  id: 'a',
  checkout: 'a'.repeat(64),
  profile: 'interactive',
  time: 1,
  status: 'passed',
  version: 'v1',
  bytes: 100,
  sha256: 'a'.repeat(64),
  source: 'clean-at-boundaries',
  commit: 'a'.repeat(40),
  firmware: { image: 100, capacity: 200, remaining: 100, minimum: 10 },
};
const next: FirmwareEntry = {
  ...base,
  id: 'b',
  bytes: 110,
  sha256: 'b'.repeat(64),
  firmware: { image: 110, capacity: 200, remaining: 90, minimum: 10 },
};

it('compares A to B with explicit byte and reserve delta', () => {
  const compared = compareFirmware(base, next);
  expect(compared).toMatchObject({
    bytesDelta: 10,
    reserveDelta: -10,
    sameHash: false,
  });
  expect(comparisonHtml(base, next, compared!)).toContain('+10 B');
});

it('refuses different profiles/checkouts and the same archived record', () => {
  expect(compareFirmware(base, base)).toBeUndefined();
  expect(compareFirmware(base, { ...next, profile: 'smoke' })).toBeUndefined();
  expect(
    compareFirmware(base, { ...next, checkout: 'b'.repeat(64) }),
  ).toBeUndefined();
});

it('does not equate sizes with hashes or infer missing partition measurements', () => {
  const legacy = { ...base };
  delete legacy.firmware;
  const b = { ...next, bytes: 100 };
  delete b.firmware;
  expect(compareFirmware(legacy, b)).toMatchObject({
    bytesDelta: 0,
    sameHash: false,
  });
  expect(compareFirmware(legacy, b)?.reserveDelta).toBeUndefined();
  expect(comparisonHtml(legacy, b, compareFirmware(legacy, b)!)).toContain(
    'Unavailable',
  );
  expect(
    compareFirmware(base, {
      ...next,
      firmware: { image: 110, capacity: 300, remaining: 190, minimum: 10 },
    })?.reserveDelta,
  ).toBeUndefined();
});

it('escapes displayed metadata and never exposes the archive path', () => {
  const changed = { ...next, version: '<script>bad</script>' };
  const html = comparisonHtml(base, changed, compareFirmware(base, changed)!);
  expect(html).toContain('&lt;script&gt;bad&lt;/script&gt;');
  expect(html).not.toContain('<script>');
  expect(html).toContain('default-src');
});
