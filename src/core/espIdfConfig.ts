import {
  type ConfigValues,
  type FirmwareProfile,
  firmwareProfiles,
  recordOf,
} from './buildTypes';

// Only these reviewed, public hardware/build options may leave the source parser.
export const configKeys = [
  'CONFIG_IDF_TARGET',
  'CONFIG_IDF_TARGET_ESP32S3',
  'CONFIG_ESP_MAIN_TASK_STACK_SIZE',
  'CONFIG_ESPTOOLPY_FLASHSIZE_8MB',
  'CONFIG_PARTITION_TABLE_CUSTOM',
  'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME',
  'CONFIG_PARTITION_TABLE_OFFSET',
  'CONFIG_FATFS_LFN_STACK',
  'CONFIG_FATFS_MAX_LFN',
  'CONFIG_COMPILER_STACK_CHECK_MODE_STRONG',
  'CONFIG_LWIP_DNS_MAX_HOST_IP',
  'CONFIG_BT_ENABLED',
  'CONFIG_BASALT_SD_SMOKE',
  'CONFIG_BASALT_MOCK_NETWORK',
  'CONFIG_BASALT_BATTERY_MV',
] as const;
type Key = (typeof configKeys)[number];
const known = new Set<string>(configKeys);
export const configLimit = 256 * 1024;
type Profiles = Partial<Record<FirmwareProfile, ConfigValues>>;

function integerValue(value: string): string | undefined {
  if (!/^(?:[0-9]{1,10}|0x[0-9a-fA-F]{1,8})$/.test(value)) return undefined;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= 0xffffffff
    ? String(number)
    : undefined;
}
function normalizeStandard(key: string, value: string): string | undefined {
  switch (key) {
    case 'CONFIG_IDF_TARGET':
      return /^"esp32(?:s2|s3|c2|c3|c5|c6|c61|h2|h4|p4)?"$/.test(value)
        ? value
        : undefined;
    case 'CONFIG_PARTITION_TABLE_CUSTOM_FILENAME':
      // Never retain an arbitrary path or string, even if it is in a known option.
      return value === '"partitions.csv"' ? value : undefined;
    case 'CONFIG_ESP_MAIN_TASK_STACK_SIZE':
    case 'CONFIG_PARTITION_TABLE_OFFSET':
    case 'CONFIG_FATFS_MAX_LFN':
      return integerValue(value);
    default:
      return value === 'y' || value === 'n' ? value : undefined;
  }
}
function normalize(key: string, value: string): string | undefined {
  return key === 'CONFIG_LWIP_DNS_MAX_HOST_IP'
    ? /^[1-8]$/.test(value)
      ? value
      : undefined
    : normalizeStandard(key, value);
}
function configLine(raw: string): { key: string; value: string } | undefined {
  const line = raw.trim();
  const unset = /^# (CONFIG_[A-Z0-9_]+) is not set$/.exec(line)?.[1];
  if (unset) return { key: unset, value: 'n' };
  const assignment = /^(CONFIG_[A-Z0-9_]+)=(.*)$/.exec(line);
  const key = assignment?.[1],
    value = assignment?.[2];
  return key === undefined || value === undefined ? undefined : { key, value };
}

/** Ignore unknown options without retaining their values. Reject ambiguous reviewed rows. */
export function parseConfig(text: string): ConfigValues | undefined {
  if (text.length > configLimit || text.includes('\0')) return undefined;
  const result: Record<string, string> = {};
  for (const raw of text.split(/\r?\n/)) {
    const row = configLine(raw);
    if (!row || !known.has(row.key)) continue;
    if (Object.hasOwn(result, row.key)) return undefined;
    const value = normalize(row.key, row.value);
    if (value === undefined) return undefined;
    result[row.key] = value;
  }
  return result;
}

/** Revalidate historical evidence; do not copy unknown, arbitrary or oversized fields. */
export function validConfig(value: unknown): ConfigValues | undefined {
  const row = recordOf(value);
  if (!row) return undefined;
  const result: Record<string, string> = {};
  for (const key of configKeys) {
    if (!Object.hasOwn(row, key)) continue;
    const input = row[key];
    if (typeof input !== 'string') return undefined;
    const normalized = normalize(key, input);
    if (normalized === undefined || input !== normalized) return undefined;
    result[key] = normalized;
  }
  return Object.keys(result).length ? result : undefined;
}

const expectedCases = [
  'smoke=n',
  'diag=n',
  'case ${1-} in',
  'interactive) ;;',
  'smoke) smoke=y ;;',
  'diagnostics) diag=y ;;',
  '*) echo "Expected interactive, smoke or diagnostics" >&2; exit 2 ;;',
  'esac',
].join('\n');
const expectedOverrides = [
  'cat > "$out/variant.defaults" <<EOF',
  'CONFIG_BASALT_SD_SMOKE=$smoke',
  'CONFIG_BASALT_MOCK_NETWORK=$diag',
  'CONFIG_BASALT_BATTERY_MV=$diag',
  'EOF',
].join('\n');

const bleCases = expectedCases
  .replace('diag=n', 'diag=n\nble=y')
  .replace('smoke) smoke=y ;;', 'smoke) smoke=y; ble=n ;;');
const bleOverrides = expectedOverrides.replace(
  'CONFIG_BASALT_BATTERY_MV=$diag',
  'CONFIG_BASALT_BATTERY_MV=$diag\nCONFIG_BT_ENABLED=$ble',
);
function profileLayout(lines: string): 'legacy' | 'ble' | undefined {
  const unique = (fragment: string) =>
    lines.indexOf(fragment) !== -1 &&
    lines.indexOf(fragment) === lines.lastIndexOf(fragment);
  if (
    !unique(
      '-DSDKCONFIG_DEFAULTS="$PWD/sdkconfig.defaults;$out/variant.defaults" build size',
    )
  )
    return undefined;
  if (unique(bleCases) && unique(bleOverrides)) return 'ble';
  if (unique(expectedCases) && unique(expectedOverrides)) return 'legacy';
  return undefined;
}
function assignmentCounts(lines: string, layout: 'legacy' | 'ble'): boolean {
  const counts = (pattern: RegExp) => (lines.match(pattern) ?? []).length;
  return (
    counts(/\b(?:smoke|diag)=/g) === 4 &&
    counts(/CONFIG_BASALT_(?:SD_SMOKE|MOCK_NETWORK|BATTERY_MV)=/g) === 3 &&
    counts(/\bble=/g) === (layout === 'ble' ? 2 : 0) &&
    counts(/CONFIG_BT_ENABLED=/g) === (layout === 'ble' ? 1 : 0)
  );
}
/**
 * Not a Bash interpreter: only recognize the documented, literal Basalt profile
 * block and ordered defaults argument. Any unsupported workflow stays unknown.
 */
export function profileOverrides(text: string): Profiles | undefined {
  if (text.length > configLimit || text.includes('\0')) return undefined;
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .join('\n');
  const layout = profileLayout(lines);
  if (!layout || !assignmentCounts(lines, layout)) return undefined;
  const profile = (smoke: string, diag: string): ConfigValues => ({
    CONFIG_BASALT_SD_SMOKE: smoke,
    CONFIG_BASALT_MOCK_NETWORK: diag,
    CONFIG_BASALT_BATTERY_MV: diag,
    ...(layout === 'ble'
      ? { CONFIG_BT_ENABLED: smoke === 'y' ? 'n' : 'y' }
      : {}),
  });
  return {
    interactive: profile('n', 'n'),
    smoke: profile('y', 'n'),
    diagnostics: profile('n', 'y'),
  };
}

export function compareProfiles(
  defaults: ConfigValues | undefined,
  overrides: Profiles | undefined,
): Profiles {
  if (!defaults || !overrides) return {};
  const result: Profiles = {};
  for (const profile of firmwareProfiles) {
    const variant = overrides[profile];
    if (variant) result[profile] = { ...defaults, ...variant };
  }
  return result;
}

export function validateConfig(values: ConfigValues): string[] {
  const problems: string[] = [];
  if (values.CONFIG_BASALT_SD_SMOKE === 'y') {
    if (values.CONFIG_BASALT_MOCK_NETWORK === 'y')
      problems.push('Mock network is incompatible with smoke mode (Kconfig).');
    if (values.CONFIG_BASALT_BATTERY_MV === 'y')
      problems.push(
        'Battery voltage is incompatible with smoke mode (Kconfig).',
      );
  }
  if (
    values.CONFIG_IDF_TARGET !== undefined &&
    values.CONFIG_IDF_TARGET !== '"esp32s3"'
  )
    problems.push('Target differs from the ADV ESP32-S3 workflow requirement.');
  if (values.CONFIG_IDF_TARGET_ESP32S3 === 'n')
    problems.push('ESP32-S3 target flag is explicitly disabled.');
  if (
    values.CONFIG_ESP_MAIN_TASK_STACK_SIZE !== undefined &&
    values.CONFIG_ESP_MAIN_TASK_STACK_SIZE !== '16384'
  )
    problems.push(
      'Main task stack differs from the workflow requirement (16384 bytes).',
    );
  return [...problems, ...securityWarnings(values)];
}

function securityWarnings(values: ConfigValues): string[] {
  const problems: string[] = [];
  if (values.CONFIG_COMPILER_STACK_CHECK_MODE_STRONG === 'n')
    problems.push('Strong compiler stack protection is disabled.');
  if (
    values.CONFIG_LWIP_DNS_MAX_HOST_IP !== undefined &&
    values.CONFIG_LWIP_DNS_MAX_HOST_IP !== '1'
  )
    problems.push(
      'DNS host address limit differs from the SDK security baseline.',
    );
  return problems;
}

export function differingKeys(
  declared: ConfigValues | undefined,
  observed: ConfigValues | undefined,
): Key[] {
  return configKeys.filter(
    (key) =>
      declared?.[key] !== undefined &&
      observed?.[key] !== undefined &&
      declared[key] !== observed[key],
  );
}
