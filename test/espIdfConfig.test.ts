import { expect, it } from 'vitest';

import {
  compareProfiles,
  differingKeys,
  parseConfig,
  profileOverrides,
  validateConfig,
  validConfig,
} from '../src/core/espIdfConfig';

export const workflow = [
  'smoke=n',
  'diag=n',
  'case ${1-} in',
  '    interactive) ;;',
  '    smoke) smoke=y ;;',
  '    diagnostics) diag=y ;;',
  '    *) echo "Expected interactive, smoke or diagnostics" >&2; exit 2 ;;',
  'esac',
  'cat > "$out/variant.defaults" <<EOF',
  'CONFIG_BASALT_SD_SMOKE=$smoke',
  'CONFIG_BASALT_MOCK_NETWORK=$diag',
  'CONFIG_BASALT_BATTERY_MV=$diag',
  'EOF',
  '    -DSDKCONFIG_DEFAULTS="$PWD/sdkconfig.defaults;$out/variant.defaults" build size',
].join('\n');

it('parses only reviewed symbols, explicit unset and canonical integer values', () => {
  expect(
    parseConfig(
      'CONFIG_BASALT_SD_SMOKE=y\r\n# CONFIG_BASALT_MOCK_NETWORK is not set\r\nCONFIG_PARTITION_TABLE_OFFSET=0x8000\nCONFIG_PRIVATE_KEY="secret"\n',
    ),
  ).toEqual({
    CONFIG_BASALT_SD_SMOKE: 'y',
    CONFIG_BASALT_MOCK_NETWORK: 'n',
    CONFIG_PARTITION_TABLE_OFFSET: '32768',
  });
  expect(
    parseConfig(
      'CONFIG_BASALT_SD_SMOKE=y\n# CONFIG_BASALT_SD_SMOKE is not set',
    ),
  ).toBeUndefined();
  expect(
    parseConfig('CONFIG_PARTITION_TABLE_CUSTOM_FILENAME="<script>"'),
  ).toBeUndefined();
  expect(parseConfig('CONFIG_ESP_MAIN_TASK_STACK_SIZE=one')).toBeUndefined();
  expect(parseConfig('CONFIG_ESPTOOLPY_FLASHSIZE_8MB=no')).toBeUndefined();
  expect(parseConfig('x'.repeat(262145))).toBeUndefined();
});

it('projects only recognized fixed workflow, with no guesses for unknown profiles', () => {
  const values = parseConfig(
    'CONFIG_FATFS_MAX_LFN=64\nCONFIG_BASALT_SD_SMOKE=y',
  );
  expect(values).toBeDefined();
  const result = compareProfiles(values, profileOverrides(workflow));
  expect(result.interactive?.CONFIG_BASALT_SD_SMOKE).toBe('n');
  expect(result.smoke?.CONFIG_BASALT_SD_SMOKE).toBe('y');
  expect(result.diagnostics?.CONFIG_BASALT_MOCK_NETWORK).toBe('y');
  expect(result.diagnostics?.CONFIG_BASALT_BATTERY_MV).toBe('y');
  expect(result.smoke?.CONFIG_FATFS_MAX_LFN).toBe('64');
  expect(result.interactive?.CONFIG_IDF_TARGET).toBeUndefined();
  expect(
    profileOverrides(workflow.replace('smoke=y', 'smoke=n')),
  ).toBeUndefined();
  expect(
    profileOverrides(workflow.replace('$diag', '$unknown')),
  ).toBeUndefined();
  expect(profileOverrides(workflow + '\nsmoke=y')).toBeUndefined();
  expect(compareProfiles(values, undefined)).toEqual({});
  expect(compareProfiles(undefined, profileOverrides(workflow))).toEqual({});
});

it('reports only evidenced incompatible options, not missing values', () => {
  expect(validateConfig({})).toEqual([]);
  const config = parseConfig(
    'CONFIG_BASALT_SD_SMOKE=y\nCONFIG_BASALT_MOCK_NETWORK=y\nCONFIG_BASALT_BATTERY_MV=y\nCONFIG_IDF_TARGET="esp32"\nCONFIG_ESP_MAIN_TASK_STACK_SIZE=8192',
  );
  expect(config).toBeDefined();
  expect(validateConfig(config ?? {})).toHaveLength(4);
});

it('sanitizes retained evidence and reports only comparable differences', () => {
  expect(validConfig(undefined)).toBeUndefined();
  expect(validConfig({ unknown: 'sensitive' })).toBeUndefined();
  expect(
    validConfig({ CONFIG_BASALT_SD_SMOKE: 'n', CONFIG_UNKNOWN: 'ignored' }),
  ).toEqual({ CONFIG_BASALT_SD_SMOKE: 'n' });
  expect(validConfig({ CONFIG_BASALT_SD_SMOKE: 5 })).toBeUndefined();
  expect(
    validConfig({ CONFIG_PARTITION_TABLE_OFFSET: '0x8000' }),
  ).toBeUndefined();
  expect(validateConfig({ CONFIG_IDF_TARGET_ESP32S3: 'n' })).toHaveLength(1);
  expect(
    differingKeys(
      { CONFIG_BASALT_SD_SMOKE: 'n', CONFIG_FATFS_MAX_LFN: '64' },
      { CONFIG_BASALT_SD_SMOKE: 'y' },
    ),
  ).toEqual(['CONFIG_BASALT_SD_SMOKE']);
  expect(differingKeys(undefined, {})).toEqual([]);
});

it('projects the documented BLE variant and reviews SDK protection options without exposing unrelated values', () => {
  const updated = workflow
    .replace('diag=n', 'diag=n\nble=y')
    .replace('smoke) smoke=y ;;', 'smoke) smoke=y; ble=n ;;')
    .replace(
      'CONFIG_BASALT_BATTERY_MV=$diag',
      'CONFIG_BASALT_BATTERY_MV=$diag\nCONFIG_BT_ENABLED=$ble',
    );
  const overrides = profileOverrides(updated);
  expect(overrides?.interactive?.CONFIG_BT_ENABLED).toBe('y');
  expect(overrides?.smoke?.CONFIG_BT_ENABLED).toBe('n');
  expect(overrides?.diagnostics?.CONFIG_BT_ENABLED).toBe('y');
  const config = parseConfig(
    'CONFIG_COMPILER_STACK_CHECK_MODE_STRONG=n\nCONFIG_LWIP_DNS_MAX_HOST_IP=2\nCONFIG_CONFIDENTIAL="private"',
  );
  expect(config).toEqual({
    CONFIG_COMPILER_STACK_CHECK_MODE_STRONG: 'n',
    CONFIG_LWIP_DNS_MAX_HOST_IP: '2',
  });
  expect(validateConfig(config ?? {})).toHaveLength(2);
  expect(parseConfig('CONFIG_LWIP_DNS_MAX_HOST_IP=9')).toBeUndefined();
  expect(validateConfig({})).toEqual([]);
});
