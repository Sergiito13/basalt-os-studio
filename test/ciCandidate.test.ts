import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, expect, it } from 'vitest';

import { FirmwareArchive } from '../src/build/firmwareArchive';
import { candidateCommit, candidateFixture } from './support/candidate';
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'studio-ci-candidate-'));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});
it('imports a complete verified CI candidate without inventing a local successful build or clean source', async () => {
  const source = join(root, 'candidate');
  const archive = new FirmwareArchive(join(root, 'archive'));
  const fixture = await candidateFixture(source);
  expect(await archive.importCandidate('file:project', source)).toBe('saved');
  const entry = (await archive.list('file:project')).entries[0];
  expect(entry).toMatchObject({
    status: 'candidate',
    source: 'ci-declared',
    commit: candidateCommit,
    sha256: fixture.manifest.files[2]?.sha256,
    sdk: {
      basis: 'candidate-manifest',
      indexDigest: fixture.manifest.sdkIndexDigest,
    },
  });
  if (!entry) throw Error('Missing fixture entry');
  const recovered = await archive.recovery('file:project', entry);
  expect(recovered).toMatchObject({
    state: 'verified',
    manifest: { files: fixture.manifest.files },
    provenance: {
      source: 'ci-declared',
      commit: candidateCommit,
      sdk: { indexDigest: fixture.manifest.sdkIndexDigest },
    },
  });
  expect(await archive.verify('file:other-project', entry)).toEqual({
    state: 'invalid',
  });
});
it('rejects a missing, mismatched, extra or unsafe CI artifact and never saves it', async () => {
  const source = join(root, 'candidate');
  const archive = new FirmwareArchive(join(root, 'archive'));
  const fixture = await candidateFixture(source);
  await writeFile(
    join(source, 'manifest.json'),
    JSON.stringify({
      ...fixture.manifest,
      files: [
        { ...fixture.manifest.files[0], name: '../bootloader.bin' },
        ...fixture.manifest.files.slice(1),
      ],
    }),
  );
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
  await writeFile(
    join(source, 'manifest.json'),
    JSON.stringify(fixture.manifest),
  );
  await writeFile(join(source, 'ota.bin'), 'unexpected');
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
  await rm(join(source, 'ota.bin'));
  await writeFile(join(source, 'application.bin'), 'modified');
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
  expect((await archive.list('file:project')).entries).toHaveLength(0);
});

it('rejects duplicate keys, wrong SDK digest and missing license', async () => {
  const source = join(root, 'candidate');
  const archive = new FirmwareArchive(join(root, 'archive'));
  const fixture = await candidateFixture(source);
  const manifest = JSON.stringify(fixture.manifest);
  await writeFile(
    join(source, 'manifest.json'),
    manifest.replace(
      '"schemaVersion":1',
      '"schemaVersion":1,"schemaVersion":1',
    ),
  );
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
  await writeFile(
    join(source, 'manifest.json'),
    JSON.stringify({
      ...fixture.manifest,
      sdkIndexDigest: 'sha256:' + 'f'.repeat(64),
    }),
  );
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
  await writeFile(join(source, 'manifest.json'), manifest);
  await rm(join(source, 'BMI270-config-LICENSE.txt'));
  expect(await archive.importCandidate('file:project', source)).toBe('invalid');
});
