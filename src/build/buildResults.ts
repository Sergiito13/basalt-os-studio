import { lstat, open, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative } from 'node:path';

import type {
  DiramMetrics,
  FirmwareMetrics,
  TestMetrics,
} from '../core/buildTypes';
import { parseConfig, validConfig } from '../core/espIdfConfig';
import { memoryTextLimit, parseMemorySections } from './memorySections';

export async function readConfigEvidence(folder: string) {
  const text = await readPrefix(folder, 'config-evidence.txt', 8192, true);
  return text === undefined ? undefined : validConfig(parseConfig(text));
}

export async function readMemorySections(folder: string) {
  const text = await readPrefix(
    folder,
    'memory-sections.txt',
    memoryTextLimit,
    true,
  );
  return text === undefined ? undefined : parseMemorySections(text);
}

function validNumbers(values: readonly number[]): boolean {
  return values.every(Number.isSafeInteger);
}

export function parseFirmwareMetrics(
  text: string,
): FirmwareMetrics | undefined {
  const match =
    /^Factory app: (\d+) \/ (\d+) bytes, free (-?\d+) bytes \((-?\d+(?:\.\d+)?)%\); minimum (\d+) bytes$/.exec(
      text.trim(),
    );
  if (!match) return undefined;
  const image = Number(match[1]),
    capacity = Number(match[2]),
    remaining = Number(match[3]),
    percent = Number(match[4]),
    minimum = Number(match[5]);
  if (
    !validNumbers([image, capacity, remaining, minimum]) ||
    image <= 0 ||
    capacity <= 0 ||
    minimum <= 0
  )
    return undefined;
  if (
    capacity - image !== remaining ||
    minimum > capacity ||
    Math.abs((100 * remaining) / capacity - percent) > 0.011
  )
    return undefined;
  return { image, capacity, remaining, minimum };
}

/** ESP-IDF size table DIRAM linked bytes, not runtime free heap. */
export function parseDiramMetrics(text: string): DiramMetrics | undefined {
  const match =
    /^[│|]\s*DIRAM\s*[│|]\s*(\d+)\s*[│|]\s*(\d+(?:\.\d+)?)\s*[│|]\s*(\d+)\s*[│|]\s*(\d+)\s*[│|]$/.exec(
      text.trim(),
    );
  if (!match) return undefined;
  const used = Number(match[1]),
    percent = Number(match[2]),
    remaining = Number(match[3]),
    capacity = Number(match[4]);
  if (
    !validNumbers([used, remaining, capacity]) ||
    capacity <= 0 ||
    capacity - used !== remaining ||
    Math.abs((100 * used) / capacity - percent) > 0.011
  )
    return undefined;
  return { used, remaining, capacity };
}

export async function readDiramMetrics(
  folder: string,
): Promise<DiramMetrics | undefined> {
  const text = await readPrefix(folder, 'diram.txt', 256, true);
  return text === undefined ? undefined : parseDiramMetrics(text);
}

/** Only the first JUnit testsuite opening tag; never parse external XML entities. */
export function parseTestMetrics(text: string): TestMetrics | undefined {
  const root = /^\s*(?:<\?xml[^?]*\?>\s*)?<testsuite\b([^>]*)>/.exec(text)?.[1];
  if (!root) return undefined;
  const attr = (name: string) => {
    const matches = [
      ...root.matchAll(
        new RegExp('(?:^|\\s)' + name + '="(\\d+)"(?=\\s|$)', 'g'),
      ),
    ];
    return matches.length === 1 ? Number(matches[0]?.[1]) : undefined;
  };
  const tests = attr('tests'),
    failed = attr('failures'),
    skipped = attr('skipped'),
    disabled = attr('disabled');
  if (
    tests === undefined ||
    failed === undefined ||
    skipped === undefined ||
    disabled === undefined
  )
    return undefined;
  return validateTestMetrics({ tests, failed, skipped, disabled });
}

function validateTestMetrics(metrics: TestMetrics): TestMetrics | undefined {
  const { tests, failed, skipped, disabled } = metrics;
  if (
    !validNumbers([tests, failed, skipped, disabled]) ||
    failed > tests ||
    skipped > tests ||
    disabled > tests ||
    failed + skipped > tests
  )
    return undefined;
  return metrics;
}

async function safeFile(
  folder: string,
  name: string,
): Promise<string | undefined> {
  const path = join(folder, name);
  const entry = await lstat(path);
  if (!entry.isFile() || entry.isSymbolicLink()) return undefined;
  const actual = await realpath(path);
  return relative(folder, actual) === name ? actual : undefined;
}

async function readPrefix(
  folder: string,
  name: string,
  limit: number,
  complete: boolean,
): Promise<string | undefined> {
  try {
    const path = await safeFile(folder, name);
    if (!path) return undefined;
    const file = await open(path, 'r');
    try {
      const buffer = Buffer.alloc(limit + 1);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      if (complete && bytesRead > limit) return undefined;
      return buffer.subarray(0, bytesRead).toString('utf8');
    } finally {
      await file.close();
    }
  } catch {
    return undefined;
  }
}

export async function readFirmwareMetrics(
  folder: string,
): Promise<FirmwareMetrics | undefined> {
  const text = await readPrefix(folder, 'metrics.txt', 256, true);
  return text === undefined ? undefined : parseFirmwareMetrics(text);
}

export async function readTestMetrics(
  folder: string,
): Promise<TestMetrics | undefined> {
  const text = await readPrefix(folder, 'tests.xml', 4096, false);
  return text === undefined ? undefined : parseTestMetrics(text);
}

/** Clean only fresh extension-owned temporary result roots. Never workspace files. */
export async function cleanupResult(folder: string): Promise<void> {
  const parent = await realpath(tmpdir());
  if (
    dirname(folder) !== parent ||
    !basename(folder).startsWith('basalt-studio-result-')
  )
    throw new Error('Unrecognized result location');
  await rm(folder, { recursive: true, force: true });
}
