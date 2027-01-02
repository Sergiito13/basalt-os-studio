import { execFile } from 'node:child_process';

import { expect, it, vi } from 'vitest';

import { inspectCachedImage } from '../src/build/sdkImage';
import { metadata, ref557 } from './support/sdk';
vi.mock('node:child_process', () => ({
  execFile: vi.fn(
    (
      _exe: unknown,
      _args: unknown,
      _options: unknown,
      callback: (error: null, result: unknown) => void,
    ) => callback(null, { stdout: JSON.stringify(metadata(ref557)) }),
  ),
}));
it('calls only the local Docker image inspect with bounded data and fixed digest, never pull/run or a tag', async () => {
  const docker = 'fixture-absolute-docker';
  expect(
    await inspectCachedImage('unix:///var/run/docker.sock', ref557, docker),
  ).toEqual(metadata(ref557));
  expect(execFile).toHaveBeenCalledWith(
    docker,
    [
      '--host',
      'unix:///var/run/docker.sock',
      'image',
      'inspect',
      '--format',
      expect.stringContaining('json .RepoDigests'),
      ref557,
    ],
    expect.objectContaining({
      timeout: 5000,
      maxBuffer: 8192,
      env: expect.objectContaining({
        DOCKER_CONTEXT: '',
        DOCKER_HOST: '',
        DOCKER_TLS_VERIFY: '',
        DOCKER_CERT_PATH: '',
      }) as unknown,
    }),
    expect.any(Function),
  );
  vi.mocked(execFile).mockClear();
  for (const [host, ref] of [
    ['tcp://remote:2375', ref557],
    ['unix:///var/run/docker.sock', 'espressif/idf:latest'],
    ['unix:///var/run/docker.sock', 'untrusted/' + ref557],
  ])
    expect(await inspectCachedImage(host!, ref!, docker)).toBeUndefined();
  expect(execFile).not.toHaveBeenCalled();
});
