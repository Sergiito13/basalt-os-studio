import {
  type DiramMetrics,
  type MemoryRegion,
  recordOf,
} from '../core/buildTypes';

export const memoryRowsLimit = 64;
export const memoryTextLimit = 16384;
const regions = [
  'Flash Code',
  'Flash Data',
  'DIRAM',
  'IRAM',
  'DRAM',
  'RTC SLOW',
  'RTC FAST',
  'PSRAM',
] as const;
const sectionPattern = /^\.[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,30}$/;
const maxBytes = 1 << 30;

function validName(value: unknown): value is string {
  return (
    typeof value === 'string' && regions.some((region) => region === value)
  );
}
function byteValue(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= maxBytes
  );
}
function validSection(
  value: unknown,
): MemoryRegion['sections'][number] | undefined {
  const section = recordOf(value);
  if (
    !section ||
    typeof section.name !== 'string' ||
    !sectionPattern.test(section.name) ||
    !byteValue(section.bytes)
  )
    return;
  return { name: section.name, bytes: section.bytes };
}
function capacityOf(
  row: Record<string, unknown>,
  used: number,
): Pick<MemoryRegion, 'capacity' | 'remaining'> | undefined {
  if (row.capacity === undefined && row.remaining === undefined) return {};
  if (
    !byteValue(row.capacity) ||
    !byteValue(row.remaining) ||
    row.capacity === 0 ||
    row.capacity - used !== row.remaining
  )
    return;
  return { capacity: row.capacity, remaining: row.remaining };
}
function validatedSections(
  value: unknown,
  used: number,
): MemoryRegion['sections'] | undefined {
  if (!Array.isArray(value) || value.length > memoryRowsLimit) return;
  const sections: MemoryRegion['sections'] = [];
  for (const raw of value) {
    const section = validSection(raw);
    if (!section || sections.some((previous) => previous.name === section.name))
      return;
    sections.push(section);
  }
  if (
    sections.length &&
    sections.reduce((total, section) => total + section.bytes, 0) !== used
  )
    return;
  return sections;
}
function validRegion(value: unknown): MemoryRegion | undefined {
  const row = recordOf(value);
  if (!row || !validName(row.name) || !byteValue(row.used)) return;
  const capacity = capacityOf(row, row.used);
  const sections = validatedSections(row.sections, row.used);
  if (!capacity || !sections) return;
  return { name: row.name, used: row.used, ...capacity, sections };
}
export function validMemorySections(
  value: unknown,
): MemoryRegion[] | undefined {
  if (!Array.isArray(value) || !value.length || value.length > regions.length)
    return;
  const result: MemoryRegion[] = [];
  for (const raw of value) {
    const region = validRegion(raw);
    if (!region || result.some((previous) => previous.name === region.name))
      return;
    result.push(region);
  }
  if (
    result.reduce((count, region) => count + region.sections.length + 1, 0) >
    memoryRowsLimit
  )
    return;
  return result;
}
function parseBytes(text: string): number | undefined {
  if (!/^\d{1,10}$/.test(text)) return;
  const value = Number(text);
  return byteValue(value) ? value : undefined;
}
function percentageAgrees(
  percent: string,
  used: number,
  capacity: number,
): boolean {
  return (
    capacity > 0 &&
    /^\d+(?:\.\d+)?$/.test(percent) &&
    Math.abs((100 * used) / capacity - Number(percent)) <= 0.011
  );
}
function parseCapacity(
  fields: string[],
  used: number,
): Pick<MemoryRegion, 'capacity' | 'remaining'> | undefined {
  const [percent = '', free = '', limit = ''] = fields;
  if (fields.every((value) => !value)) return {};
  const remaining = parseBytes(free),
    capacity = parseBytes(limit);
  if (capacity === undefined || remaining === undefined) return;
  if (
    capacity - used !== remaining ||
    !percentageAgrees(percent, used, capacity)
  )
    return;
  return { capacity, remaining };
}
function parseRow(line: string): string[] | undefined {
  const cells = line.trim().split(/[│|]/);
  if (cells.length !== 7 || cells[0] !== '' || cells[6] !== '') return;
  return cells.slice(1, 6).map((cell) => cell.trim());
}
function sectionPercentAgrees(
  percent: string,
  used: number,
  capacity: number | undefined,
): boolean {
  return (
    !percent ||
    (capacity !== undefined && percentageAgrees(percent, used, capacity))
  );
}
function parseSection(
  fields: string[],
  region: MemoryRegion | undefined,
): boolean {
  const [name = '', bytes = '', percent = '', free, limit] = fields;
  const size = parseBytes(bytes);
  if (
    !region ||
    !sectionPattern.test(name) ||
    size === undefined ||
    free ||
    limit
  )
    return false;
  // Only accept a section's percent if it agrees with the parent region capacity.
  if (!sectionPercentAgrees(percent, size, region.capacity)) return false;
  region.sections.push({ name, bytes: size });
  return true;
}
function parseRegion(fields: string[]): MemoryRegion | undefined {
  const [name = '', bytes = ''] = fields;
  const used = parseBytes(bytes);
  if (!validName(name) || used === undefined) return;
  const capacity = parseCapacity(fields.slice(2), used);
  if (!capacity) return;
  return { name, used, ...capacity, sections: [] };
}
/** Strict, bounded parsing of the captured ESP-IDF Memory Type Usage Summary rows. */
export function parseMemorySections(text: string): MemoryRegion[] | undefined {
  if (!text || text.length > memoryTextLimit) return;
  const rows = text.trim().split(/\r?\n/);
  if (rows.length > memoryRowsLimit) return;
  const result: MemoryRegion[] = [];
  for (const row of rows) {
    const fields = parseRow(row);
    if (!fields) return;
    if (fields[0]?.startsWith('.')) {
      if (!parseSection(fields, result.at(-1))) return;
    } else {
      const region = parseRegion(fields);
      if (!region) return;
      result.push(region);
    }
  }
  return validMemorySections(result);
}

/** Refuse a table whose independently captured DIRAM row contradicts the summary. */
export function consistentMemorySections(
  memory: MemoryRegion[] | undefined,
  diram: DiramMetrics | undefined,
): MemoryRegion[] | undefined {
  if (!memory || !diram) return memory;
  const region = memory.find((row) => row.name === 'DIRAM');
  if (
    !region ||
    region.used !== diram.used ||
    region.capacity !== diram.capacity ||
    region.remaining !== diram.remaining
  )
    return;
  return memory;
}
