import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { recordOf } from '../core/buildTypes';
import { isSdkReference, type SdkPin, sdkReference } from '../workspace/sdkPin';

const execute = promisify(execFile);
export const dockerEnvironment = {
  DOCKER_CONTEXT: '',
  DOCKER_HOST: '',
  DOCKER_TLS_VERIFY: '',
  DOCKER_CERT_PATH: '',
};
export function localDockerHost(platform: string): string | undefined {
  if (platform === 'win32') return 'npipe:////./pipe/docker_engine';
  if (platform === 'linux' || platform === 'darwin')
    return 'unix:///var/run/docker.sock';
  return undefined;
}
export function imageId(value: string): string | undefined {
  return /^sha256:[a-f0-9]{64}$/.test(value.trim()) ? value.trim() : undefined;
}
const format =
  '{"id":{{json .Id}},"os":{{json .Os}},"architecture":{{json .Architecture}},"repoDigests":{{json .RepoDigests}}}';

/** Inspect just four bounded fields for an exact local immutable image reference. */
export async function inspectCachedImage(
  host: string,
  ref: string,
  executable: string,
): Promise<unknown> {
  if (
    (host !== localDockerHost('win32') && host !== localDockerHost('linux')) ||
    !isSdkReference(ref)
  )
    return undefined;
  try {
    const { stdout } = await execute(
      executable,
      ['--host', host, 'image', 'inspect', '--format', format, ref],
      {
        timeout: 5000,
        maxBuffer: 8192,
        windowsHide: true,
        env: { ...process.env, ...dockerEnvironment },
      },
    );
    try {
      return JSON.parse(stdout) as unknown;
    } catch {
      return null;
    }
  } catch {
    return undefined;
  }
}
export type ImageInspector = typeof inspectCachedImage;
export type ObservedImage = {
  id: string;
  ref: string;
  platform: 'linux/amd64';
};
export type ImageEvidence =
  { kind: 'ready'; image: ObservedImage } | { kind: 'missing' | 'mismatch' };
function matchesRepoDigests(value: unknown, ref: string): boolean {
  if (
    !Array.isArray(value) ||
    value.length > 64 ||
    !value.every(
      (item: unknown) => typeof item === 'string' && item.length <= 256,
    )
  )
    return false;
  return value.includes(ref) || value.includes('docker.io/' + ref);
}
export function validateImage(
  raw: unknown,
  ref: string,
): ObservedImage | undefined {
  const data = recordOf(raw);
  if (
    !data ||
    !isSdkReference(ref) ||
    typeof data.id !== 'string' ||
    data.os !== 'linux' ||
    data.architecture !== 'amd64'
  )
    return undefined;
  const id = imageId(data.id);
  if (!id || id !== data.id || !matchesRepoDigests(data.repoDigests, ref))
    return undefined;
  return { id, ref, platform: 'linux/amd64' };
}
export async function observeSdkImage(
  pin: SdkPin,
  host: string,
  executable: string,
  inspect: ImageInspector = inspectCachedImage,
): Promise<ImageEvidence> {
  const refs = [
    sdkReference(pin.indexDigest),
    ...(pin.version === '5.5.7' && pin.linuxAmd64Digest
      ? [sdkReference(pin.linuxAmd64Digest)]
      : []),
  ];
  for (const ref of refs) {
    if (!ref) return { kind: 'mismatch' };
    const raw = await inspect(host, ref, executable);
    if (raw === undefined) continue;
    const image = validateImage(raw, ref);
    return image ? { kind: 'ready', image } : { kind: 'mismatch' };
  }
  return { kind: 'missing' };
}
