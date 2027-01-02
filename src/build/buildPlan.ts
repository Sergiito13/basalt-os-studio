import { mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  type BuildOperation,
  type FirmwareProfile,
  isFirmwareProfile,
  operationLabel,
} from '../core/buildTypes';
import { configKeys } from '../core/espIdfConfig';
import { planSimulator } from '../simulator/desktopSimulator';
import { fixedPathStatus } from '../workspace/fixedPaths';
import {
  readSdkPin,
  type SdkPin,
  sdkPinStillMatches,
} from '../workspace/sdkPin';
import { findTool } from '../workspace/toolPaths';
import { cleanupResult } from './buildResults';
import {
  dockerEnvironment,
  type ImageInspector,
  inspectCachedImage,
  localDockerHost,
  observeSdkImage,
} from './sdkImage';
export { imageId, localDockerHost } from './sdkImage';
// The existing CI script remains authoritative, including its 32KiB reserve gate.
// Capture only bounded metric rows; full output stays in VS Code task terminal.
const capture = `set -u
bash tools/check-cardputer.sh "$1" | awk '
{
  print
  fflush()
  if ($0 ~ /Memory Type Usage Summary/) {
    section_capture=1
    section_count=0
    section_done=0
  }
  if (section_capture && index($0, "Memory Type/Section") == 0 && ($0 ~ /^[[:space:]]*│/ || $0 ~ /^[[:space:]]*[|]/)) {
    section_count++
    if (section_count <= 64 && length($0) <= 256) sections[section_count]=$0
    else section_capture=0
  }
  if (section_capture && $0 ~ /^Total image size:/) {
    section_capture=0
    section_done=1
  }
  if (length($0) <= 256 && $0 ~ /^Factory app: [0-9]+ . [0-9]+ bytes, free -?[0-9]+ bytes/) app=$0
  if (length($0) <= 256 && $0 ~ /^[[:space:]]*[^[:alnum:]]+[[:space:]]*DIRAM[[:space:]]+[^[:alnum:]]/) diram=$0
}
END {
  if (app != "") print app > "/studio-result/metrics.txt"
  if (diram != "") print diram > "/studio-result/diram.txt"
  if (section_done && section_count > 0) {
    for(i=1;i<=section_count;i++) print sections[i] > "/studio-result/memory-sections.txt"
  }
}'
rc=\${PIPESTATUS[0]}
# The official workflow uses one fresh /tmp/basalt-adv.XXXXXXXX directory.
# Capture the app and known companion files only after successful budget/configuration check.
if [ "$rc" -eq 0 ]; then
  shopt -s nullglob
  dirs=(/tmp/basalt-adv.????????)
  if [ "\${#dirs[@]}" -eq 1 ] && [ -d "\${dirs[0]}" ] && [ ! -L "\${dirs[0]}" ] && [ ! -L "\${dirs[0]}/build" ]; then
    bin="\${dirs[0]}/build/basalt_cardputer_adv.bin"
    if [ -f "$bin" ] && [ ! -L "$bin" ]; then
      size=$(wc -c < "$bin")
      if [ "$size" -gt 0 ] && [ "$size" -le 8388608 ]; then
        cp -- "$bin" /studio-result/application.bin || echo "Studio: application copy unavailable" >&2
      fi
    fi
    config="\${dirs[0]}/sdkconfig"
    if [ -f "$config" ] && [ ! -L "$config" ] && [ "$(wc -c < "$config")" -le 262144 ]; then
      keys='${configKeys.map((key) => key.slice(7)).join('|')}'
      # Never copy the full sdkconfig or arbitrary string/path values.
      grep -E '^(CONFIG_('"$keys"')=([yn]|[0-9]{1,10}|0x[0-9a-fA-F]{1,8}|"(esp32(s2|s3|c2|c3|c5|c6|c61|h2|h4|p4)?|partitions[.]csv)")|# CONFIG_('"$keys"') is not set)$' "$config" > /studio-result/config-evidence.txt || true
    fi
    build="\${dirs[0]}/build"
    if [ ! -L "$build/bootloader" ] && [ ! -L "$build/partition_table" ]; then
      for spec in "bootloader/bootloader.bin:bootloader.bin:32768" "partition_table/partition-table.bin:partition-table.bin:4096" "flasher_args.json:flasher_args.json:16384"; do
        IFS=: read -r source target limit <<< "$spec"
        file="$build/$source"
        if [ -f "$file" ] && [ ! -L "$file" ]; then
          size=$(wc -c < "$file")
          if [ "$size" -gt 0 ] && [ "$size" -le "$limit" ]; then
            cp -- "$file" "/studio-result/$target" || echo "Studio: recovery companion unavailable" >&2
          fi
        fi
      done
    fi
  fi
fi
exit "$rc"`;

export type BuildPlan =
  | {
      kind: 'ready';
      command: string;
      args: string[];
      cwd: string;
      label: string;
      result?: string;
      env?: Record<string, string>;
      sdk?: SdkPin;
    }
  | { kind: 'unavailable'; reason: string };

function mountSafe(path: string): boolean {
  return !/[,\r\n"]/.test(path);
}

async function fixedPath(
  root: string,
  parts: readonly string[],
): Promise<boolean> {
  return (await fixedPathStatus(root, parts)) === 'present';
}
async function newResult(): Promise<string> {
  return mkdtemp(join(await realpath(tmpdir()), 'basalt-studio-result-'));
}

function unavailable(reason: string): BuildPlan {
  return { kind: 'unavailable', reason };
}

async function firmwarePlan(
  cwd: string,
  platform: string,
  profile: FirmwareProfile,
  inspect: ImageInspector,
  resolveDocker: DockerResolver,
): Promise<BuildPlan> {
  const host = localDockerHost(platform);
  if (!host || !mountSafe(cwd))
    return unavailable(
      'Firmware build requires a supported local Docker engine and regular workspace path.',
    );
  if (
    !(await fixedPath(cwd, ['tools', 'check-cardputer.sh'])) ||
    !(await fixedPath(cwd, ['firmware', 'cardputer-adv', 'CMakeLists.txt']))
  )
    return unavailable(
      'Open a BasaltOS checkout containing the Cardputer ADV workflow.',
    );
  const declaration = await readSdkPin(cwd);
  if (declaration.kind !== 'ready')
    return unavailable(
      'Missing or invalid reviewed ESP-IDF project pin. No image query or download attempted.',
    );
  const docker = await resolveDocker(cwd, platform);
  if (!docker)
    return unavailable(
      'Local Docker CLI unavailable. No image query or download attempted.',
    );
  const evidence = await observeSdkImage(
    declaration.pin,
    host,
    docker,
    inspect,
  );
  if (evidence.kind !== 'ready')
    return unavailable(
      `Declared ESP-IDF ${declaration.pin.version}: cached image missing or identity/platform mismatch. No download attempted.`,
    );
  if (!(await sdkPinStillMatches(cwd, declaration.pin)))
    return unavailable(
      'Project SDK pin changed during local inspection. Retry explicitly.',
    );
  const id = evidence.image.id;
  const result = await newResult();
  if (!mountSafe(result)) {
    // The temp root is generated by Studio and contains nothing yet.
    await cleanupResult(result);
    return unavailable('Temporary path cannot be mounted safely.');
  }
  return {
    kind: 'ready',
    command: docker,
    cwd,
    env: dockerEnvironment,
    sdk: declaration.pin,
    label:
      operationLabel(profile) +
      ` (ESP-IDF ${declaration.pin.version} declared)`,
    result,
    args: [
      '--host',
      host,
      'run',
      '--rm',
      '--pull=never',
      '--platform',
      'linux/amd64',
      '--network',
      'none',
      '--cpus',
      '2',
      '--memory',
      '4g',
      '--cap-drop',
      'ALL',
      '--security-opt',
      'no-new-privileges',
      '--mount',
      'type=bind,source=' + cwd + ',target=/src,readonly',
      '--mount',
      'type=bind,source=' + result + ',target=/studio-result',
      '-w',
      '/src',
      id,
      'bash',
      '-c',
      capture,
      'studio-build',
      profile,
    ],
  };
}

type DockerResolver = (
  root: string,
  platform: string,
) => Promise<string | undefined>;
const localDocker: DockerResolver = (root, platform) =>
  findTool('docker', platform, process.env.PATH ?? '', root);

/** No tools start until an explicit command. This planner checks only the local cached image. */
export async function planBuild(
  root: string,
  platform: string,
  operation: BuildOperation,
  inspect = inspectCachedImage,
  resolveDocker = localDocker,
): Promise<BuildPlan> {
  const local = await planSimulator(root, platform, 'configure');
  if (local.kind !== 'ready')
    return unavailable('Recognized trusted local project required.');
  if (isFirmwareProfile(operation))
    return firmwarePlan(local.cwd, platform, operation, inspect, resolveDocker);
  if (operation === 'hostBuild')
    return {
      kind: 'ready',
      command: 'cmake',
      cwd: local.cwd,
      label: operationLabel(operation),
      args: ['--build', '--preset', 'desktop-debug', '--parallel', '2'],
    };
  const result = await newResult();
  return {
    kind: 'ready',
    command: 'ctest',
    cwd: local.cwd,
    label: operationLabel(operation),
    args: [
      '--preset',
      'desktop-debug',
      '--parallel',
      '2',
      '--output-junit',
      join(result, 'tests.xml'),
    ],
    result,
  };
}
