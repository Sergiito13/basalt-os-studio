import {
  type ImageInspector,
  inspectCachedImage,
  localDockerHost,
  observeSdkImage,
} from '../build/sdkImage';
import { readSdkPin } from '../workspace/sdkPin';
import { findTool } from '../workspace/toolPaths';
export { findTool } from '../workspace/toolPaths';
export type ToolState = 'present' | 'missing' | 'unavailable' | 'unsupported';
export interface ToolCheck {
  name: string;
  state: ToolState;
  detail: string;
}

function presence(name: string, path: string | undefined): ToolCheck {
  return {
    name,
    state: path ? 'present' : 'missing',
    detail: path
      ? 'Found on local PATH; not executed or version-tested.'
      : 'Not found on local PATH. Configure the local toolchain.',
  };
}

async function dockerCheck(
  platform: string,
  docker: string | undefined,
  root: string,
  inspect: ImageInspector,
): Promise<ToolCheck> {
  const host = localDockerHost(platform);
  if (!host)
    return {
      name: 'ESP-IDF',
      state: 'unsupported',
      detail: 'No supported local Docker endpoint.',
    };
  const sdk = await readSdkPin(root);
  const declared =
    sdk.kind === 'ready'
      ? `Declared ESP-IDF ${sdk.pin.version} (${sdk.pin.source}). `
      : 'Declared SDK: N/D (missing or invalid pin). ';
  if (!docker)
    return {
      name: 'ESP-IDF',
      state: 'missing',
      detail:
        declared +
        'Docker CLI missing; observed image/version N/D. No engine or image query attempted.',
    };
  if (sdk.kind !== 'ready')
    return {
      name: 'ESP-IDF',
      state: 'unavailable',
      detail:
        declared + 'Observed image/version: N/D. No engine query attempted.',
    };
  const evidence = await observeSdkImage(sdk.pin, host, docker, inspect);
  return evidence.kind === 'ready'
    ? {
        name: 'ESP-IDF',
        state: 'present',
        detail:
          declared +
          `Observed local image: ${evidence.image.ref} (${evidence.image.id}; linux/amd64). SDK version actually compiled: N/D; runtime/build not tested.`,
      }
    : {
        name: 'ESP-IDF',
        state: 'unavailable',
        detail:
          declared +
          'Observed image/version: N/D (missing or mismatched local identity/platform). No start, pull or build attempted.',
      };
}
export async function inspectTools(
  platform: string,
  path: string,
  root: string,
  inspect = inspectCachedImage,
): Promise<ToolCheck[]> {
  const locate = (name: string) => findTool(name, platform, path, root);
  const [cmake, ninja, clang, gcc, msvc, docker] = await Promise.all(
    ['cmake', 'ninja', 'clang++', 'g++', 'cl', 'docker'].map(locate),
  );
  return [
    presence('CMake', cmake),
    presence('Ninja', ninja),
    presence('C++ compiler (clang++ / g++ / cl)', clang ?? gcc ?? msvc),
    presence('Docker CLI', docker),
    await dockerCheck(platform, docker, root, inspect),
  ];
}
