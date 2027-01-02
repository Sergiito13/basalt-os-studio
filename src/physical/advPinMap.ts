export const sources = {
  board: 'https://docs.m5stack.com/en/core/Cardputer-Adv',
  schematic:
    'https://m5stack-doc.oss-cn-shenzhen.aliyuncs.com/1178/Sch_M5CardputerAdv_v1.0_2025_06_20_17_19_58.pdf',
  stamp:
    'https://m5stack-doc.oss-cn-shenzhen.aliyuncs.com/1150/Sch_StampS3_v0.3.3.pdf',
  chip: 'https://docs.espressif.com/projects/esp-idf/en/v5.4.5/esp32s3/api-reference/peripherals/gpio.html',
  codec: 'https://github.com/m5stack/M5Unified/blob/master/src/M5Unified.inl',
  firmware:
    'https://github.com/Sergiito13/basalt-os/tree/fc197645026edf2d71843c027772d8423d496150/firmware/cardputer-adv/main',
} as const;
export type PinStatus =
  'internal' | 'shared' | 'exposed' | 'reserved' | 'unknown';
export type FirmwareStatus =
  'registered' | 'conditional' | 'documented' | 'unknown';
export type Role =
  | 'dedicated'
  | 'i2c-sda'
  | 'i2c-scl'
  | 'spi-sck'
  | 'spi-mosi'
  | 'spi-miso'
  | 'spi-cs'
  | 'uart-tx'
  | 'uart-rx';
export const roleLabels: Record<Role, string> = {
  dedicated: 'Dedicated GPIO (input/output)',
  'i2c-sda': 'I2C SDA',
  'i2c-scl': 'I2C SCL',
  'spi-sck': 'SPI clock',
  'spi-mosi': 'SPI MOSI',
  'spi-miso': 'SPI MISO',
  'spi-cs': 'SPI chip select',
  'uart-tx': 'UART TX',
  'uart-rx': 'UART RX',
};
export const statusLabels: Record<PinStatus, string> = {
  internal: 'Internal occupied',
  shared: 'Shared documented bus',
  exposed: 'Exposed — review',
  reserved: 'Reserved / strap',
  unknown: 'Unknown / not exposed',
};
export const firmwareLabels: Record<FirmwareStatus, string> = {
  registered: 'Registered in pinned firmware',
  conditional: 'Conditional in pinned firmware',
  documented: 'Hardware documented; use not established in pinned firmware',
  unknown: 'Not established',
};
export type Pin = {
  gpio: number;
  status: PinStatus;
  signal: string;
  group: string;
  firmware: FirmwareStatus;
  notes: string;
  source: string;
  role?: Role;
  strap?: boolean;
};
type Contact = {
  contact: number;
  schematic: number;
  gpio: number | null;
  label: string;
};
export const capBus: readonly Contact[] = [
  { contact: 1, schematic: 1, gpio: 3, label: 'RESET' },
  { contact: 2, schematic: 14, gpio: null, label: '5VIN' },
  { contact: 3, schematic: 2, gpio: 4, label: 'INT' },
  { contact: 4, schematic: 13, gpio: null, label: 'GND' },
  { contact: 5, schematic: 3, gpio: 6, label: 'BUSY' },
  { contact: 6, schematic: 12, gpio: null, label: '5VOUT' },
  { contact: 7, schematic: 4, gpio: 40, label: 'SCK' },
  { contact: 8, schematic: 11, gpio: 8, label: 'I2C_SDA' },
  { contact: 9, schematic: 5, gpio: 14, label: 'MOSI' },
  { contact: 10, schematic: 10, gpio: 9, label: 'I2C_SCL' },
  { contact: 11, schematic: 6, gpio: 39, label: 'MISO' },
  { contact: 12, schematic: 9, gpio: 13, label: 'UART_TX' },
  { contact: 13, schematic: 7, gpio: 5, label: 'CS' },
  { contact: 14, schematic: 8, gpio: 15, label: 'UART_RX' },
];
export const grove = [
  { contact: 'Black', gpio: null, label: 'GND' },
  { contact: 'Red', gpio: null, label: '5V' },
  { contact: 'Yellow', gpio: 2, label: 'G2 / SDA net' },
  { contact: 'White', gpio: 1, label: 'G1 / SCL net' },
] as const;
const board = 'ADV schematic sheet ';
function pin(
  gpio: number,
  status: PinStatus,
  signal: string,
  group: string,
  firmware: FirmwareStatus,
  notes: string,
  source: string,
  role?: Role,
  strap = false,
): Pin {
  return {
    gpio,
    status,
    signal,
    group,
    firmware,
    notes,
    source,
    ...(role ? { role } : {}),
    ...(strap ? { strap } : {}),
  };
}
const cap = 'Cap-Bus';
const i2c = 'Internal I2C';
const i2cNote =
  'Keyboard TCA8418 (0x34), codec ES8311 (0x18, M5Unified), BMI270 (0x69) and Cap-Bus. Keyboard, BMI270 (alternate 0x68 probe) and ES8311 test-tone driver share I2C; check physical bus arbitration.';
const sdNote =
  'SD and Cap-Bus share this SPI signal. SD uses SPI2 on the pinned firmware. Separate chip selects and bus arbitration must be verified.';
const strapNote = 'ESP32-S3 strapping pin: boot-level constraints apply.';
export const advPins: readonly Pin[] = [
  pin(
    0,
    'reserved',
    'G0 / BOOT button',
    'Buttons',
    'documented',
    strapNote + ' BTN2 and module user button; not an expansion GPIO.',
    board + '1; Stamp-S3A; Espressif',
    undefined,
    true,
  ),
  pin(
    1,
    'exposed',
    'Grove white / SCL net',
    'Grove',
    'documented',
    'External GPIO exposed; schematic J2 label IIC_SCL. Product page labels PORT.CUSTOM. Firmware use not established.',
    board + '1 and product PinMap',
    'i2c-scl',
  ),
  pin(
    2,
    'exposed',
    'Grove yellow / SDA net',
    'Grove',
    'documented',
    'External GPIO exposed; schematic J2 label IIC_SDA. Product page labels PORT.CUSTOM. Firmware use not established.',
    board + '1 and product PinMap',
    'i2c-sda',
  ),
  pin(
    3,
    'reserved',
    'Cap RESET label',
    cap,
    'documented',
    strapNote +
      ' Label describes Cap module function, not the board EN reset button.',
    board + '4 and product PinMap; Espressif',
    undefined,
    true,
  ),
  pin(
    4,
    'exposed',
    'Cap INT label',
    cap,
    'documented',
    'Module-dependent label; electrical direction and firmware assignment are not established.',
    board + '4 and product PinMap',
  ),
  pin(
    5,
    'exposed',
    'Cap CS label',
    cap,
    'documented',
    'Module chip-select label, distinct from SD GPIO12; no active module or firmware use established.',
    board + '4 and product PinMap',
    'spi-cs',
  ),
  pin(
    6,
    'exposed',
    'Cap BUSY label',
    cap,
    'documented',
    'Module-dependent label; direction and firmware use not established.',
    board + '4 and product PinMap',
  ),
  pin(
    7,
    'unknown',
    'Internal FPC IO1',
    'Internal route',
    'unknown',
    'ADV sheet 1 shows FPC1 IO1. Not on documented external connectors; no verified function.',
    board + '1',
  ),
  pin(
    8,
    'shared',
    'SDA',
    i2c,
    'registered',
    i2cNote,
    board + '2, 3, 4; keyboard_controller.hpp; M5Unified',
    'i2c-sda',
  ),
  pin(
    9,
    'shared',
    'SCL',
    i2c,
    'registered',
    i2cNote,
    board + '2, 3, 4; keyboard_controller.hpp; M5Unified',
    'i2c-scl',
  ),
  pin(
    10,
    'internal',
    'Battery ADC',
    'Battery',
    'conditional',
    'Battery divider, ADC1 channel 9; pinned firmware samples only with CONFIG_BASALT_BATTERY_MV.',
    board + '1; battery.cpp; runtime.cpp',
  ),
  pin(
    11,
    'internal',
    'Keyboard INT',
    'Keyboard',
    'documented',
    'TCA8418 interrupt wired. Pinned keyboard driver polls I2C; interrupt/wake use not established.',
    board + '2; keyboard_controller.hpp; docs/power-management.md',
  ),
  pin(
    12,
    'internal',
    'microSD CS',
    'microSD',
    'registered',
    'Dedicated SD chip select on SPI2; Cap CS label is GPIO5.',
    board + '1; sd_card.cpp',
    'spi-cs',
  ),
  pin(
    13,
    'exposed',
    'Cap UART_TX label',
    cap,
    'documented',
    'Host product label UART_TX; schematic P3 labels GPS-RX from module perspective. Confirm module direction.',
    board + '4 and product PinMap',
    'uart-tx',
  ),
  pin(
    14,
    'shared',
    'microSD / Cap MOSI',
    'Shared SPI',
    'registered',
    sdNote,
    board + '1, 4; sd_card.cpp',
    'spi-mosi',
  ),
  pin(
    15,
    'exposed',
    'Cap UART_RX label',
    cap,
    'documented',
    'Host product label UART_RX; schematic P3 labels GPS-TX from module perspective. Confirm module direction.',
    board + '4 and product PinMap',
    'uart-rx',
  ),
  ...[16, 17, 18].map((gpio) =>
    pin(
      gpio,
      'unknown',
      'Stamp internal J1 route',
      'Internal route',
      'unknown',
      'Stamp schematic lists this signal on J1; no verified external ADV connector or function.',
      'Stamp-S3A v0.3.3',
    ),
  ),
  pin(
    19,
    'reserved',
    'USB D−',
    'USB',
    'documented',
    'Native USB data signal, not expansion GPIO.',
    'Stamp-S3A v0.3.3; Espressif',
  ),
  pin(
    20,
    'reserved',
    'USB D+',
    'USB',
    'documented',
    'Native USB data signal, not expansion GPIO.',
    'Stamp-S3A v0.3.3; Espressif',
  ),
  pin(
    21,
    'internal',
    'WS2812 RGB data',
    'RGB',
    'documented',
    'RGB data line; pinned display code explicitly does not drive it. GPIO38 supplies RGB power.',
    'Stamp-S3A v0.3.3; display.cpp',
  ),
  ...[26, 27, 28, 29, 30, 31, 32].map((gpio) =>
    pin(
      gpio,
      'reserved',
      'Flash / internal SPI domain',
      'Flash',
      'unknown',
      'ESP32-S3 flash/PSRAM SPI0/1 domain; no external ADV contact. Do not assign.',
      'Espressif GPIO guidance; Stamp-S3A',
    ),
  ),
  pin(
    33,
    'internal',
    'LCD RST',
    'Display',
    'registered',
    'ST7789V2 reset; display SPI3 configured in pinned firmware.',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    34,
    'internal',
    'LCD RS / DC',
    'Display',
    'registered',
    'ST7789V2 command/data signal.',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    35,
    'internal',
    'LCD DAT / MOSI',
    'Display',
    'registered',
    'ST7789V2 SPI3 data line (half-duplex SIO in pinned firmware).',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    36,
    'internal',
    'LCD SCK',
    'Display',
    'registered',
    'ST7789V2 SPI3 clock; not the microSD/Cap SPI bus.',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    37,
    'internal',
    'LCD CS',
    'Display',
    'registered',
    'ST7789V2 chip select.',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    38,
    'internal',
    'LCD backlight / RGB power',
    'Display / RGB',
    'registered',
    'Coupled LCD backlight and RGB supply control; not two independently assignable GPIOs.',
    'Product PinMap; Stamp-S3A; display.cpp',
  ),
  pin(
    39,
    'shared',
    'microSD / Cap MISO',
    'Shared SPI',
    'registered',
    sdNote,
    board + '1, 4; sd_card.cpp',
    'spi-miso',
  ),
  pin(
    40,
    'shared',
    'microSD / Cap SCK',
    'Shared SPI',
    'registered',
    sdNote,
    board + '1, 4; sd_card.cpp',
    'spi-sck',
  ),
  pin(
    41,
    'internal',
    'ES8311 SCLK',
    'Audio',
    'conditional',
    'Codec bit clock, explicit low-volume I2S TX tone in interactive/diagnostics; physical verification pending.',
    board + '3 and product PinMap',
  ),
  pin(
    42,
    'internal',
    'ES8311 DSDIN',
    'Audio',
    'conditional',
    'Codec digital audio input used by the I2S TX test-tone driver; physical verification pending.',
    board + '3 and product PinMap',
  ),
  pin(
    43,
    'internal',
    'ES8311 LRCK',
    'Audio',
    'conditional',
    'Codec word/select clock used by explicit I2S TX test tone; physical verification pending.',
    board + '3 and product PinMap',
  ),
  pin(
    44,
    'internal',
    'IR emitter TX',
    'IR',
    'documented',
    'Board IR LED driven from GPIO44; no pinned driver asserted.',
    board + '1 and product PinMap',
  ),
  pin(
    45,
    'reserved',
    'Strapping / no external contact',
    'Strapping',
    'unknown',
    strapNote + ' No verified external ADV connector.',
    'Espressif GPIO guidance; Stamp-S3A',
    undefined,
    true,
  ),
  pin(
    46,
    'internal',
    'ES8311 ASDOUT',
    'Audio',
    'documented',
    strapNote + ' Codec digital audio output; hardware documented only.',
    board + '3; Espressif',
    undefined,
    true,
  ),
  ...[47, 48].map((gpio) =>
    pin(
      gpio,
      'unknown',
      'No documented ADV assignment',
      'Unknown',
      'unknown',
      'No verified external contact or assignment. Not a free GPIO.',
      'Espressif GPIO guidance; ADV and Stamp schematics',
    ),
  ),
];
export function pinFor(gpio: number): Pin | undefined {
  return advPins.find((p) => p.gpio === gpio);
}
export function isExternal(gpio: number): boolean {
  return (
    capBus.some((c) => c.gpio === gpio) || grove.some((c) => c.gpio === gpio)
  );
}
export type Assessment = {
  state: 'conflict' | 'shared-review' | 'review' | 'unavailable';
  message: string;
};
export function assessAssignment(gpio: number, role: Role): Assessment {
  const p = pinFor(gpio);
  if (!p || p.status === 'unknown')
    return {
      state: 'unavailable',
      message:
        'No verified assignment or external contact. Do not treat as available.',
    };
  if (p.strap || p.status === 'internal' || p.status === 'reserved')
    return {
      state: 'conflict',
      message:
        'Existing internal function, boot constraint or reserved domain. Do not assign a second function.',
    };
  if (p.status === 'shared') {
    return p.role === role
      ? {
          state: 'shared-review',
          message:
            'Same documented bus signal, conditional only. Verify controller ownership, topology, voltage, direction and module requirements.',
        }
      : {
          state: 'conflict',
          message:
            'This GPIO carries an existing shared bus signal; a different function would conflict.',
        };
  }
  return {
    state: 'review',
    message:
      'Exposed contact only. No availability certified: verify the module pinout, voltage, direction, firmware and boot conditions.',
  };
}
export const internalAddresses: Readonly<Record<string, string>> = {
  '0x18': 'ES8311 codec (pinned audio driver)',
  '0x68': 'BMI270 alternate address probed by the motion driver',
  '0x34': 'TCA8418 keyboard (schematic / pinned driver)',
  '0x69': 'BMI270 IMU (schematic / motion driver)',
};
export function assessAddress(address: string): Assessment {
  const value = address.trim().toLowerCase();
  if (
    !/^0x[0-9a-f]{2}$/.test(value) ||
    Number(value) < 0x08 ||
    Number(value) > 0x77
  )
    return {
      state: 'review',
      message:
        'Provide a valid non-reserved 7-bit I2C address (0x08–0x77) before comparing.',
    };
  const known = internalAddresses[value];
  if (known)
    return {
      state: 'conflict',
      message: 'Documented address collision: ' + known + '.',
    };
  return {
    state: 'shared-review',
    message:
      'No match in the documented internal addresses; actual bus availability is unknown.',
  };
}
export function filterPins(
  query: string,
  status: PinStatus | 'all',
  exposure: 'all' | 'external' | 'internal',
): Pin[] {
  const q = query.trim().toLowerCase(),
    exact = /^(?:gpio|g)?(\d{1,2})$/.exec(q);
  return advPins.filter((p) => {
    if (status !== 'all' && p.status !== status) return false;
    if (exposure !== 'all' && isExternal(p.gpio) !== (exposure === 'external'))
      return false;
    if (exact) return p.gpio === Number(exact[1]);
    return [p.signal, p.group, p.notes].some((text) =>
      text.toLowerCase().includes(q),
    );
  });
}
