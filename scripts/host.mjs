import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { runTests } from '@vscode/test-electron';

const simulate = process.argv.includes('--simulator');
const buildCenter = process.argv.includes('--build-center');
const setup = process.argv.includes('--setup');
const physical = process.argv.includes('--physical-lab');
const memory = process.argv.includes('--memory-analyzer');
const idf = process.argv.includes('--esp-idf-inspector');
const report = process.argv.includes('--diagnostic-report');
const recovery = process.argv.includes('--recovery-package');
const fixture =
  simulate ||
  buildCenter ||
  setup ||
  physical ||
  memory ||
  report ||
  recovery ||
  idf
    ? await mkdtemp(join(tmpdir(), 'basalt-task-host-'))
    : undefined;
try {
  if (fixture) {
    await writeFile(
      join(fixture, 'CMakeLists.txt'),
      buildCenter
        ? 'cmake_minimum_required(VERSION 3.21)\nproject(BasaltOS LANGUAGES NONE)\nadd_custom_target(fixture ALL COMMAND ${CMAKE_COMMAND} -E echo fixture)\nenable_testing()\nadd_test(NAME fixture COMMAND ${CMAKE_COMMAND} -E true)\n'
        : 'cmake_minimum_required(VERSION 3.21)\nproject(BasaltOS LANGUAGES CXX)\nadd_executable(basalt_preview main.cpp)\nadd_executable(basalt_simulator main.cpp)\nset_target_properties(basalt_preview basalt_simulator PROPERTIES RUNTIME_OUTPUT_DIRECTORY "${CMAKE_BINARY_DIR}/simulator")\n',
    );
    await writeFile(
      join(fixture, 'CMakePresets.json'),
      JSON.stringify({
        version: 3,
        configurePresets: [
          {
            name: 'desktop-debug',
            generator: 'Ninja',
            binaryDir: '${sourceDir}/build/desktop-debug',
          },
        ],
        buildPresets: [
          { name: 'desktop-debug', configurePreset: 'desktop-debug' },
        ],
        testPresets: [
          {
            name: 'desktop-debug',
            configurePreset: 'desktop-debug',
            output: { outputOnFailure: true },
            execution: { noTestsAction: 'error' },
          },
        ],
      }),
    );
    await writeFile(join(fixture, 'main.cpp'), 'int main() { return 0; }\n');
    if (idf) {
      const fw = join(fixture, 'firmware', 'cardputer-adv');
      await mkdir(fw, { recursive: true });
      await mkdir(join(fixture, 'tools'));
      await writeFile(
        join(fw, 'sdkconfig.defaults'),
        [
          'CONFIG_ESP_MAIN_TASK_STACK_SIZE=16384',
          'CONFIG_ESPTOOLPY_FLASHSIZE_8MB=y',
          'CONFIG_PARTITION_TABLE_CUSTOM=y',
          'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="partitions.csv"',
          'CONFIG_PARTITION_TABLE_OFFSET=0x8000',
          'CONFIG_FATFS_LFN_STACK=y',
          'CONFIG_FATFS_MAX_LFN=64',
        ].join('\n'),
      );
      await writeFile(
        join(fw, 'sdkconfig'),
        [
          'CONFIG_IDF_TARGET="esp32s3"',
          'CONFIG_ESP_MAIN_TASK_STACK_SIZE=16384',
          '# CONFIG_BASALT_SD_SMOKE is not set',
          '# CONFIG_BASALT_MOCK_NETWORK is not set',
          '# CONFIG_BASALT_BATTERY_MV is not set',
        ].join('\n'),
      );
      await writeFile(
        join(fixture, 'tools', 'check-cardputer.sh'),
        [
          'smoke=n',
          'diag=n',
          'case ${1-} in',
          'interactive) ;;',
          'smoke) smoke=y ;;',
          'diagnostics) diag=y ;;',
          '*) echo "Expected interactive, smoke or diagnostics" >&2; exit 2 ;;',
          'esac',
          'cat > "$out/variant.defaults" <<EOF',
          'CONFIG_BASALT_SD_SMOKE=$smoke',
          'CONFIG_BASALT_MOCK_NETWORK=$diag',
          'CONFIG_BASALT_BATTERY_MV=$diag',
          'EOF',
          '-DSDKCONFIG_DEFAULTS="$PWD/sdkconfig.defaults;$out/variant.defaults" build size',
        ].join('\n'),
      );
    }
  }
  await runTests({
    version: '1.100.0',
    extensionDevelopmentPath: resolve('.'),
    extensionTestsPath: resolve('test/host.cjs'),
    extensionTestsEnv: {
      ...(fixture && simulate ? { BSST_TASK_HOST_FIXTURE: fixture } : {}),
      ...(fixture && buildCenter ? { BSST_BUILD_HOST_FIXTURE: fixture } : {}),
      ...(fixture && setup ? { BSST_SETUP_HOST: '1' } : {}),
      ...(fixture && physical ? { BSST_PHYSICAL_HOST: '1' } : {}),
      ...(fixture && memory ? { BSST_MEMORY_HOST: '1' } : {}),
      ...(fixture && idf ? { BSST_IDF_HOST: '1' } : {}),
      ...(process.env.BSST_IDF_CAPTURE === '1'
        ? { BSST_IDF_CAPTURE: '1' }
        : {}),
      ...(fixture && report ? { BSST_REPORT_HOST: '1' } : {}),
      ...(fixture && recovery ? { BSST_RECOVERY_PACKAGE_HOST: '1' } : {}),

      ...(process.env.BSST_PERFORMANCE_HOST === '1'
        ? { BSST_PERFORMANCE_HOST: '1' }
        : {}),
      ...(process.env.BSST_BRIDGE_HOST_ROOT
        ? { BSST_BRIDGE_HOST_ROOT: process.env.BSST_BRIDGE_HOST_ROOT }
        : {}),
    },
    launchArgs: [
      ...(fixture ? [fixture, '--disable-workspace-trust'] : []),
      '--disable-extensions',
      '--skip-welcome',
      '--skip-release-notes',
    ],
  });
} finally {
  if (fixture) await rm(fixture, { recursive: true, force: true });
}
