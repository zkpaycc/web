import { decodeId, digestHex, encodeId, type DecodedId } from '@zkpay/core';

export interface WatchEntry {
  /** The digest of the id, as 64 hex characters. */
  readonly key: string;
  readonly id: string;
  readonly label?: string;
  readonly addedAt: number;
  readonly source: 'record' | 'import' | 'kit';
}

const DATABASE = 'zkpay-explorer';
const STORE = 'watch';
export const MAX_LABEL_LENGTH = 100;

const memoryStore = new Map<string, WatchEntry>();

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open(DATABASE, 1);
    opening.onupgradeneeded = () => {
      opening.result.createObjectStore(STORE, { keyPath: 'key' });
    };
    opening.onsuccess = () => {
      resolve(opening.result);
    };
    opening.onerror = () => {
      reject(opening.error ?? new Error('The browser refused its database'));
    };
  });
}

async function inStore(mode: IDBTransactionMode, use: (store: IDBObjectStore) => void): Promise<boolean> {
  const database = await openDatabase();
  if (database === null) return false;
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode);
      transaction.oncomplete = () => {
        resolve();
      };
      transaction.onabort = () => {
        reject(transaction.error ?? new Error('The browser gave up on its database'));
      };
      use(transaction.objectStore(STORE));
    });
    return true;
  } finally {
    database.close();
  }
}

export async function listWatchEntries(): Promise<readonly WatchEntry[]> {
  let entries: readonly WatchEntry[] = [...memoryStore.values()];
  await inStore('readonly', (store) => {
    const reading = store.getAll();
    reading.onsuccess = () => {
      entries = reading.result as readonly WatchEntry[];
    };
  });
  return entries.toSorted((a, b) => b.addedAt - a.addedAt);
}

export async function saveWatchEntries(entries: readonly WatchEntry[]): Promise<void> {
  const isSaved = await inStore('readwrite', (store) => {
    entries.forEach((entry) => store.put(entry));
  });
  if (!isSaved) entries.forEach((entry) => memoryStore.set(entry.key, entry));
}

export async function removeWatchEntry(key: string): Promise<void> {
  memoryStore.delete(key);
  await inStore('readwrite', (store) => store.delete(key));
}

type WatchDetails = Pick<WatchEntry, 'label' | 'source'>;

export function toWatchEntry({ fields, payload }: DecodedId, { label = '', source }: WatchDetails): WatchEntry {
  const shownLabel = label.trim().slice(0, MAX_LABEL_LENGTH);
  return {
    key: digestHex(payload),
    id: encodeId(fields),
    ...(shownLabel === '' ? {} : { label: shownLabel }),
    addedAt: Date.now(),
    source,
  };
}

export async function watchPayment(id: string, details: WatchDetails): Promise<WatchEntry> {
  const entry = toWatchEntry(decodeId(id), details);
  const known = (await listWatchEntries()).find(({ key }) => key === entry.key);
  const base = known ?? entry;
  const saved: WatchEntry =
    details.label !== undefined
      ? {
          key: base.key,
          id: base.id,
          addedAt: base.addedAt,
          source: base.source,
          ...(entry.label === undefined ? {} : { label: entry.label }),
        }
      : base;
  await saveWatchEntries([saved]);
  return saved;
}
