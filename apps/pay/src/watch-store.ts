import { decodeId, digestHex, encodeId, parse } from '@zkpay/core';

/**
 * Local-only watch list store (`EXP-01`, `EXP-06`):
 * persists full canonical v2 payment IDs in IndexedDB (`zkpay-explorer`, v1, store `watch`)
 * with an in-memory fallback when IndexedDB is unavailable. Nothing in it is ever sent to a server.
 */

export interface WatchEntry {
  readonly key: string;
  readonly id: string;
  readonly label?: string;
  readonly addedAt: number;
  readonly source: 'record' | 'order' | 'import' | 'kit';
  readonly lastRead?: {
    readonly at: number;
    readonly address: string;
    readonly balances: ReadonlyArray<{
      readonly network: string;
      readonly caip19: string;
      readonly atomic: string;
    }>;
  };
}

export const MAX_IMPORT_ROWS = 5_000;
export const MAX_IMPORT_BYTES = 5 * 1024 * 1024;

const DB_NAME = 'zkpay-explorer';
const STORE_NAME = 'watch';
const memoryFallback = new Map<string, WatchEntry>();

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        resolve(req.result);
      };
      req.onerror = () => {
        resolve(null);
      };
    } catch {
      resolve(null);
    }
  });
}

export async function listWatchEntries(): Promise<WatchEntry[]> {
  const db = await openDb();
  if (db === null) {
    return [...memoryFallback.values()].sort((a, b) => b.addedAt - a.addedAt);
  }
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).getAll();
    req.onsuccess = () => {
      const rows = (req.result as WatchEntry[]).sort((a, b) => b.addedAt - a.addedAt);
      resolve(rows);
    };
    req.onerror = () => {
      resolve([]);
    };
  });
}

export async function upsertWatchEntry(input: {
  readonly id: string;
  readonly label?: string;
  readonly source: WatchEntry['source'];
  readonly lastRead?: WatchEntry['lastRead'];
}): Promise<WatchEntry> {
  const decoded = decodeId(input.id.trim());
  const canonicalId = encodeId(decoded.fields);
  const key = digestHex(decoded.payload);
  const existing = (await listWatchEntries()).find((e) => e.key === key);

  const labelClean =
    input.label !== undefined && input.label.trim().length > 0
      ? input.label.trim().slice(0, 100)
      : existing?.label;

  const entry: WatchEntry = {
    key,
    id: canonicalId,
    ...(labelClean !== undefined ? { label: labelClean } : {}),
    addedAt: existing?.addedAt ?? Date.now(),
    source: existing?.source ?? input.source,
    ...(input.lastRead !== undefined
      ? { lastRead: input.lastRead }
      : existing?.lastRead !== undefined
        ? { lastRead: existing.lastRead }
        : {}),
  };

  const db = await openDb();
  if (db === null) {
    memoryFallback.set(entry.key, entry);
    return entry;
  }

  return new Promise((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(entry);
    tx.oncomplete = () => {
      resolve(entry);
    };
    tx.onerror = () => {
      resolve(entry);
    };
  });
}

export async function removeWatchEntry(key: string): Promise<void> {
  const db = await openDb();
  if (db === null) {
    memoryFallback.delete(key);
    return;
  }
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => {
      resolve();
    };
    tx.onerror = () => {
      resolve();
    };
  });
}

export interface WatchImportReport {
  readonly added: number;
  readonly duplicates: number;
  readonly errors: ReadonlyArray<{ readonly line: number; readonly message: string }>;
}

export async function importWatchFile(
  rawText: string,
  format: 'json' | 'csv' | 'jsonl',
  source: 'import' | 'kit' = 'import',
): Promise<WatchImportReport> {
  if (new TextEncoder().encode(rawText).byteLength > MAX_IMPORT_BYTES) {
    return {
      added: 0,
      duplicates: 0,
      errors: [{ line: 0, message: 'File exceeds the 5 MB limit' }],
    };
  }

  const items: Array<{ readonly line: number; readonly id: string; readonly label?: string }> = [];
  const errors: Array<{ readonly line: number; readonly message: string }> = [];

  if (format === 'json') {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return { added: 0, duplicates: 0, errors: [{ line: 1, message: 'Invalid JSON file' }] };
    }
    const obj = parsed as { version?: unknown; items?: unknown } | null;
    if (obj === null || obj.version !== 1 || !Array.isArray(obj.items)) {
      return {
        added: 0,
        duplicates: 0,
        errors: [
          {
            line: 1,
            message: `Unsupported export version (${typeof obj?.version === 'number' || typeof obj?.version === 'string' ? String(obj.version) : 'missing'}). Expected version 1.`,
          },
        ],
      };
    }
    if (obj.items.length > MAX_IMPORT_ROWS) {
      return {
        added: 0,
        duplicates: 0,
        errors: [{ line: 1, message: `File exceeds the ${String(MAX_IMPORT_ROWS)} row limit` }],
      };
    }
    for (let i = 0; i < obj.items.length; i += 1) {
      const row = obj.items[i] as { id?: unknown; label?: unknown } | undefined;
      if (typeof row?.id !== 'string') {
        errors.push({ line: i + 1, message: 'Missing id field' });
        continue;
      }
      items.push({
        line: i + 1,
        id: row.id,
        ...(typeof row.label === 'string' ? { label: row.label } : {}),
      });
    }
  } else if (format === 'jsonl') {
    // Recovery Kit `ids.jsonl` (`EXP-06`, `DASH-08`)
    const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
    if (lines.length > MAX_IMPORT_ROWS) {
      return {
        added: 0,
        duplicates: 0,
        errors: [{ line: 1, message: `File exceeds the ${String(MAX_IMPORT_ROWS)} row limit` }],
      };
    }
    for (let i = 0; i < lines.length; i += 1) {
      const line = (lines[i] ?? '').trim();
      if (line.length === 0) continue;
      try {
        const rec = JSON.parse(line) as { id?: unknown; label?: unknown; merchant_reference?: unknown };
        if (typeof rec.id !== 'string') {
          errors.push({ line: i + 1, message: 'Missing id in JSONL record' });
          continue;
        }
        const lbl =
          typeof rec.label === 'string'
            ? rec.label
            : typeof rec.merchant_reference === 'string'
              ? rec.merchant_reference
              : undefined;
        items.push({ line: i + 1, id: rec.id, ...(lbl !== undefined ? { label: lbl } : {}) });
      } catch {
        errors.push({ line: i + 1, message: 'Invalid JSONL line' });
      }
    }
  } else {
    const lines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) {
      return { added: 0, duplicates: 0, errors: [{ line: 1, message: 'Empty CSV file' }] };
    }
    if (lines.length - 1 > MAX_IMPORT_ROWS) {
      return {
        added: 0,
        duplicates: 0,
        errors: [{ line: 1, message: `File exceeds the ${String(MAX_IMPORT_ROWS)} row limit` }],
      };
    }
    const headers = (lines[0] ?? '').split(',').map((h) => h.trim().replace(/^"|"$/g, '').toLowerCase());
    const idIdx = headers.indexOf('id');
    const labelIdx = headers.indexOf('label');
    if (idIdx < 0) {
      return { added: 0, duplicates: 0, errors: [{ line: 1, message: 'CSV missing required "id" column' }] };
    }
    for (let i = 1; i < lines.length; i += 1) {
      const cols = (lines[i] ?? '').split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
      const rawId = cols[idIdx] ?? '';
      const rawLabel = labelIdx >= 0 ? cols[labelIdx] : undefined;
      items.push({
        line: i + 1,
        id: rawId,
        ...(rawLabel !== undefined && rawLabel.length > 0 ? { label: rawLabel } : {}),
      });
    }
  }

  const seen = new Set((await listWatchEntries()).map((e) => e.key));
  let added = 0;
  let duplicates = 0;

  for (const item of items) {
    const parsed = parse(item.id);
    if (parsed.kind !== 'id') {
      errors.push({ line: item.line, message: `Not a valid v2 payment id (${parsed.kind})` });
      continue;
    }
    const key = digestHex(parsed.id.payload);
    if (seen.has(key)) {
      duplicates += 1;
      continue;
    }
    const canonicalId = encodeId(parsed.id.fields);
    seen.add(key);
    await upsertWatchEntry({
      id: canonicalId,
      ...(item.label !== undefined ? { label: item.label } : {}),
      source,
    });
    added += 1;
  }

  return { added, duplicates, errors };
}

export function exportWatchJson(entries: readonly WatchEntry[]): string {
  return JSON.stringify(
    {
      version: 1,
      items: entries.map((e) => ({
        id: e.id,
        ...(e.label !== undefined ? { label: e.label } : {}),
      })),
    },
    null,
    2,
  );
}

export function exportWatchCsv(entries: readonly WatchEntry[]): string {
  const esc = (v: string): string => `"${v.replace(/"/g, '""')}"`;
  const rows = ['id,label'];
  for (const e of entries) {
    rows.push(`${esc(e.id)},${esc(e.label ?? '')}`);
  }
  return rows.join('\n') + '\n';
}
