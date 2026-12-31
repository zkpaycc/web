import { parse } from '@zkpay/core';
import { listWatchEntries, saveWatchEntries, toWatchEntry, type WatchEntry } from './watch-store.ts';

const MAX_ROWS = 5_000;
export const MAX_BYTES = 5 * 1024 * 1024;
const EXPORT_VERSION = 1;

type FileProblem = 'too_big' | 'too_many' | 'newer' | 'unreadable';
export type RowProblem = 'damaged' | 'no_id';

export type ImportReport =
  | { readonly kind: 'refused'; readonly problem: FileProblem }
  | {
      readonly kind: 'imported';
      readonly added: number;
      readonly known: number;
      readonly refused: readonly { readonly line: number; readonly problem: RowProblem }[];
    };

interface Row {
  readonly line: number;
  readonly id: unknown;
  readonly label: unknown;
}

type JsonObject = Readonly<Record<string, unknown>>;

function readJsonObject(text: string): JsonObject | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null ? (value as JsonObject) : undefined;
  } catch {
    return undefined;
  }
}

function readExport({ version, items }: JsonObject): readonly Row[] | FileProblem {
  if (typeof version === 'number' && version > EXPORT_VERSION) return 'newer';
  if (version !== EXPORT_VERSION || !Array.isArray(items)) return 'unreadable';
  return (items as readonly (JsonObject | null)[]).map((item, index) => ({
    line: index + 1,
    id: item?.['id'],
    label: item?.['label'],
  }));
}

function readKit(text: string): readonly Row[] {
  const lines = text.split(/\r?\n/).map((line, index) => ({ text: line.trim(), line: index + 1 }));
  return lines
    .filter((line) => line.text !== '')
    .map(({ text: json, line }) => {
      const record = readJsonObject(json);
      return { line, id: record?.['id'], label: record?.['label'] ?? record?.['reference_id'] };
    });
}

const CSV_CELL_RE = /(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r?\n|\r|$)/g;

function readCsvRecords(text: string): readonly { readonly line: number; readonly cells: readonly string[] }[] {
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let start = 1;
  let line = 1;
  for (const [whole, quoted, plain = '', end] of text.matchAll(CSV_CELL_RE)) {
    cells.push((quoted?.replaceAll('""', '"') ?? plain).trim());
    line += whole.split('\n').length - 1;
    if (end === ',') continue;
    if (cells.some((cell) => cell !== '')) records.push({ line: start, cells });
    cells = [];
    start = line;
  }
  return records;
}

function readCsv(text: string): readonly Row[] | FileProblem {
  const [header, ...records] = readCsvRecords(text);
  const columns = header?.cells.map((name) => name.toLowerCase()) ?? [];
  const idColumn = columns.indexOf('id');
  const labelColumn = columns.indexOf('label');
  if (idColumn < 0) return 'unreadable';
  return records.map(({ line, cells }) => ({ line, id: cells[idColumn], label: cells[labelColumn] }));
}

function readRows(text: string): readonly Row[] | FileProblem {
  if (new TextEncoder().encode(text).byteLength > MAX_BYTES) return 'too_big';
  const body = text.replace(/^\uFEFF/, '');
  if (!body.trimStart().startsWith('{')) return readCsv(body);

  const whole = readJsonObject(body);
  if (whole !== undefined) {
    if (!('id' in whole)) return readExport(whole);
    if ('version' in whole) {
      if (typeof whole['version'] === 'number' && whole['version'] > EXPORT_VERSION) return 'newer';
      if (whole['version'] !== EXPORT_VERSION) return 'unreadable';
      return [{ line: 1, id: whole['id'], label: whole['label'] }];
    }
    return [{ line: 1, id: whole['id'], label: whole['label'] ?? whole['reference_id'] }];
  }
  const [firstLine = ''] = body.trimStart().split('\n', 1);
  return readJsonObject(firstLine) === undefined ? 'unreadable' : readKit(body);
}

/** The list shows the newest first, so each payment counts as a millisecond older than the one before it. */
export async function importWatchList(text: string): Promise<ImportReport> {
  const rows = readRows(text);
  if (typeof rows === 'string') return { kind: 'refused', problem: rows };
  if (rows.length > MAX_ROWS) return { kind: 'refused', problem: 'too_many' };

  const listed = new Set((await listWatchEntries()).map(({ key }) => key));
  const importedAt = Date.now();
  const added = new Map<string, WatchEntry>();
  const refused: { line: number; problem: RowProblem }[] = [];
  for (const { line, id, label } of rows) {
    const parsed = parse(typeof id === 'string' ? id : '');
    if (parsed.kind !== 'id') {
      refused.push({ line, problem: parsed.kind === 'error' ? 'damaged' : 'no_id' });
      continue;
    }
    const entry = toWatchEntry(parsed.id, typeof label === 'string' ? label : '');
    if (listed.has(entry.key) || added.has(entry.key)) continue;
    added.set(entry.key, { ...entry, addedAt: importedAt - added.size });
  }
  await saveWatchEntries([...added.values()]);
  return { kind: 'imported', added: added.size, known: rows.length - refused.length - added.size, refused };
}

export function exportJson(entries: readonly WatchEntry[]): string {
  const items = entries.map(({ id, label }) => ({ id, label }));
  return JSON.stringify({ version: EXPORT_VERSION, items }, null, 2);
}

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function exportCsv(entries: readonly WatchEntry[]): string {
  const quote = (cell: string): string => {
    const safe = FORMULA_PREFIX_RE.test(cell) ? `'${cell}` : cell;
    return `"${safe.replaceAll('"', '""')}"`;
  };
  return ['id,label', ...entries.map(({ id, label = '' }) => `${quote(id)},${quote(label)}`), ''].join('\n');
}
