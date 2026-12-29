export const serialCategories = [
  'boot',
  'error',
  'warning',
  'info',
  'other',
  'partial',
] as const;
export type SerialCategory = (typeof serialCategories)[number];
export type SerialFilter = 'all' | SerialCategory;
export const serialTailLimit = 16384;
export const serialRowLimit = 256;
export const serialLineLimit = 1024;
export const serialSearchLimit = 128;

export type SerialSnapshot = { text: string; truncated: boolean };
export type SerialRow = {
  category: SerialCategory;
  text: string;
  shortened: boolean;
};
export type SerialQuery = { filter: SerialFilter; search: string };
export type SerialSource = 'none' | 'demo' | 'live';
export type SerialView = {
  source: SerialSource;
  status: string;
  query: SerialQuery;
  rows: SerialRow[];
  counts: Record<SerialCategory, number>;
  retained: number;
  omitted: boolean;
};

const defaultQuery: SerialQuery = { filter: 'all', search: '' };
export function emptyQuery(): SerialQuery {
  return { ...defaultQuery };
}

function isFilter(value: unknown): value is SerialFilter {
  return (
    value === 'all' || serialCategories.some((category) => category === value)
  );
}

function safeSearch(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= serialSearchLimit &&
    !/[\p{Cc}]/u.test(value)
  );
}

export function parseQuery(value: unknown): SerialQuery | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return undefined;
  const row = value as Record<string, unknown>;
  return isFilter(row.filter) && safeSearch(row.search)
    ? { filter: row.filter, search: row.search }
    : undefined;
}

/** ESP-IDF tags can include spaces (e.g. Basalt ADV and Basalt SD smoke).
 * The receive-only decoder strips ESC; recognize bounded common SGR
 * decoration without interpreting it or changing the displayed literal.
 */
function idfCategory(
  line: string,
): Exclude<SerialCategory, 'partial'> | undefined {
  const match =
    /^(?:\[[0-9;]{1,16}m){0,2}([EWIDV]) \(\d{1,12}\) ([\w][\w .-]{0,63}):/.exec(
      line,
    );
  if (!match) return undefined;
  switch (match[1]) {
    case 'E':
      return 'error';
    case 'W':
      return 'warning';
    case 'I':
      return match[2] === 'boot' || match[2] === 'bootloader' ? 'boot' : 'info';
    default:
      return 'other';
  }
}
/** Only explicit, anchored log syntax is classified. Never infer severity from prose. */
export function classifyLine(line: string): Exclude<SerialCategory, 'partial'> {
  const native = idfCategory(line);
  if (native) return native;
  if (/^(?:\[ERROR\](?:\s|$)|ERROR:)/.test(line)) return 'error';
  if (/^(?:\[(?:WARN|WARNING)\](?:\s|$)|(?:WARN|WARNING):)/.test(line))
    return 'warning';
  if (/^(?:ESP-ROM:|rst:0x[0-9a-fA-F]+|boot:)/.test(line)) return 'boot';
  if (/^(?:\[INFO\](?:\s|$)|INFO:)/.test(line)) return 'info';
  return 'other';
}
function rowFor(text: string, partial: boolean): SerialRow {
  const shortened = text.length > serialLineLimit;
  return {
    category: partial || shortened ? 'partial' : classifyLine(text),
    text: text.slice(0, serialLineLimit),
    shortened,
  };
}

function rowsOf(snapshot: SerialSnapshot): {
  rows: SerialRow[];
  omitted: boolean;
} {
  const truncated =
    snapshot.truncated || snapshot.text.length > serialTailLimit;
  const lines = snapshot.text.slice(-serialTailLimit).split(/\r\n|\n|\r/);
  const last = lines.length - 1;
  const rows = lines
    .map((text, index) =>
      rowFor(
        text,
        (index === 0 && truncated) || (index === last && text.length > 0),
      ),
    )
    .filter((row) => row.text.length > 0);
  return {
    rows: rows.slice(-serialRowLimit),
    omitted: truncated || rows.length > serialRowLimit,
  };
}

function matches(row: SerialRow, query: SerialQuery, needle: string): boolean {
  return (
    (query.filter === 'all' || query.filter === row.category) &&
    row.text.toLowerCase().includes(needle)
  );
}

/** Whole bounded tail, no regex search, no cumulative counts outside retained rows. */
export function analyze(
  snapshot: SerialSnapshot,
  source: SerialSource,
  status: string,
  query = emptyQuery(),
): SerialView {
  const { rows, omitted } = rowsOf(snapshot);
  const counts: Record<SerialCategory, number> = {
    boot: 0,
    error: 0,
    warning: 0,
    info: 0,
    other: 0,
    partial: 0,
  };
  for (const row of rows) counts[row.category]++;
  const needle = query.search.toLowerCase();
  return {
    source,
    status,
    query,
    rows: rows.filter((row) => matches(row, query, needle)),
    counts,
    retained: rows.length,
    omitted,
  };
}

export const demoSerial: SerialSnapshot = {
  truncated: false,
  text: [
    'ESP-ROM: demo boot (synthetic)',
    'I (12) boot: BasaltOS demonstration',
    'I (25) monitor: simulated services ready',
    'I (37) storage: RAM-only fixture mounted',
    'W (44) storage: synthetic removable-card warning',
    'E (51) keyboard: synthetic read failure',
    'I (65) keyboard: synthetic recovery complete',
    'INFO: synthetic task finished',
    'No error detected in this unclassified literal message.',
    '[WARN] demonstration warning',
    '[ERROR] demonstration error',
    'Unstructured device text (demo)',
    'Incomplete synthetic line',
  ].join('\n'),
};

/** Export only the displayed filtered snapshot, with source and limits made explicit. */
export function exportSerial(view: SerialView): string {
  const lines = view.rows.map(
    (row) =>
      '[' +
      row.category +
      '] ' +
      row.text +
      (row.shortened ? ' [line shortened]' : ''),
  );
  return [
    'BasaltOS Studio — serial analyzer',
    'Source: ' +
      (view.source === 'demo'
        ? 'SYNTHETIC DEMO (no port)'
        : 'Local receive-only session'),
    'Filtered retained lines: ' + view.rows.length + ' / ' + view.retained,
    'Filter: ' + view.query.filter,
    'Older/partial tail omitted: ' + (view.omitted ? 'yes' : 'no'),
    '',
    ...lines,
    '',
  ].join('\n');
}
