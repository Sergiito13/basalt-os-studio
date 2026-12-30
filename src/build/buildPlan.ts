import { execFile } from 'node:child_process';
import { lstat, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { promisify } from 'node:util';

import {
  type BuildOperation,
  type FirmwareProfile,
  isFirmwareProfile,
  operationLabel,
} from '../core/buildTypes';
import { planSimulator } from '../simulator/desktopSimulator';
import { cleanupResult } from './buildResults';

export const idfImage = 'espressif/idf:v5.5.4';
const execute = promisify(execFile);
const dockerEnvironment = {
  DOCKER_CONTEXT: '',
  DOCKER_HOST: '',
  DOCKER_TLS_VERIFY: '',
  DOCKER_CERT_PATH: '',
};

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
    }
  | { kind: 'unavailable'; reason: string };

export function localDockerHost(platform: string): string | undefined {
  if (platform === 'win32') return 'npipe:////./pipe/docker_engine';
  if (platform === 'linux' || platform === 'darwin')
    return 'unix:///var/run/docker.sock';
  return undefined;
}

export function imageId(value: string): string | undefined {
  return /^sha256:[a-f0-9]{64}$/.test(value.trim()) ? value.trim() : undefined;
}

export async function inspectCachedImage(
  host: string,
  executable = 'docker',
): Promise<string | undefined> {
  if (host !== localDockerHost('win32') && host !== localDockerHost('linux'))
    return undefined;
  try {
    const { stdout } = await execute(
      executable,
      ['--host', host, 'image', 'inspect', '--format', '{{.Id}}', idfImage],
      {
        timeout: 5000,
        maxBuffer: 4096,
        windowsHide: true,
        env: { ...process.env, ...dockerEnvironment },
      },
    );
    return imageId(stdout);
  } catch {
    return undefined;
  }
}

function mountSafe(path: string): boolean {
  return !/[,\r\n"]/.test(path);
}

export async function fixedPathStatus(
  root: string,
  parts: readonly string[],
): Promise<'present' | 'missing' | 'unavailable'> {
  try {
    let path = root;
    for (const [index, part] of parts.entries()) {
      path = join(path, part);
      const entry = await lstat(path);
      if (
        entry.isSymbolicLink() ||
        (index === parts.length - 1 ? !entry.isFile() : !entry.isDirectory())
      )
        return 'unavailable';
    }
    return relative(root, await realpath(path)) === join(...parts)
      ? 'present'
      : 'unavailable';
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ENOENT'
      ? 'missing'
      : 'unavailable';
  }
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
  inspect: (host: string) => Promise<string | undefined>,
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
  const id = imageId((await inspect(host)) ?? '');
  if (!id)
    return unavailable(
      'Local Docker engine or cached ESP-IDF 5.5.4 image unavailable. Start the local Linux engine and prepare the image yourself, then retry. No download attempted.',
    );
  const result = await newResult();
  if (!mountSafe(result)) {
    // The temp root is generated by Studio and contains nothing yet.
    await cleanupResult(result);
    return unavailable('Temporary path cannot be mounted safely.');
  }
  return {
    kind: 'ready',
    command: 'docker',
    cwd,
    env: dockerEnvironment,
    label: operationLabel(profile),
    result,
    args: [
      '--host',
      host,
      'run',
      '--rm',
      '--pull=never',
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

/** No tools start until an explicit command. This planner checks only the local cached image. */
export async function planBuild(
  root: string,
  platform: string,
  operation: BuildOperation,
  inspect = inspectCachedImage,
): Promise<BuildPlan> {
  const local = await planSimulator(root, platform, 'configure');
  if (local.kind !== 'ready')
    return unavailable('Recognized trusted local project required.');
  if (isFirmwareProfile(operation))
    return firmwarePlan(local.cwd, platform, operation, inspect);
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
