// Every LRCLib result for a song is kept in IndexedDB, so lyrics (and the
// choice between results) still work offline, e.g. with downloaded songs.
import type { LrclibItem } from './lyrics/lrclib';

export type StoredTrack = {
  key: string;
  title: string;
  artist: string;
  durationMs: number;
  candidates: LrclibItem[];
  /** null = none chosen (no automatic match and the user has not picked one) */
  selectedId: number | null;
  /** true once the user picked by hand; a refresh then keeps their choice */
  manual: boolean;
  fetchedAt: number;
};

const DB_NAME = 'lyrics-viewer';
const STORE = 'tracks';

/** Title + artist only: streamed and downloaded copies can differ by a second. */
export const trackKey = (title: string, artist: string) =>
  `${title.trim().toLowerCase()}\u0000${artist.trim().toLowerCase()}`;

let dbPromise: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'key' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  }));

const run = async <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) => {
  const d = await db();
  return new Promise<T>((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
};

export const getTrack = async (key: string): Promise<StoredTrack | undefined> => {
  try {
    return await run<StoredTrack | undefined>('readonly', (s) => s.get(key));
  } catch {
    return undefined;
  }
};

export const listTracks = async (): Promise<StoredTrack[]> => {
  try {
    return await run<StoredTrack[]>('readonly', (s) => s.getAll());
  } catch {
    return [];
  }
};

export const putTrack = async (t: StoredTrack) => {
  try {
    await run('readwrite', (s) => s.put(t));
  } catch {
    /* storage unavailable: lyrics still show, just not offline */
  }
};

// ---------- backup (export / import) ----------

const BACKUP_APP = 'lyrics-viewer';
const BACKUP_VERSION = 1;

type Backup = { app: string; version: number; exportedAt: string; tracks: StoredTrack[] };

/** The whole library as a JSON file, so it can be moved to another phone. */
export const exportLibrary = async (): Promise<{ json: string; count: number }> => {
  const tracks = await listTracks();
  const backup: Backup = { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), tracks };
  return { json: JSON.stringify(backup), count: tracks.length };
};

const isTrack = (t: unknown): t is StoredTrack => {
  const o = t as StoredTrack;
  return (
    !!o &&
    typeof o === 'object' &&
    typeof o.title === 'string' &&
    typeof o.artist === 'string' &&
    Array.isArray(o.candidates) &&
    o.candidates.every((c) => c && typeof c === 'object' && typeof c.id === 'number')
  );
};

export class BackupError extends Error {}

/**
 * Merges a backup into the library. A song already saved here keeps the
 * user's hand-picked lyrics over an automatic choice; otherwise the most
 * recently fetched copy wins. Returns how many songs were added or updated.
 */
export const importLibrary = async (json: string): Promise<{ added: number; updated: number }> => {
  let data: Partial<Backup>;
  try {
    data = JSON.parse(json);
  } catch {
    throw new BackupError('not json');
  }
  if (!data || data.app !== BACKUP_APP || !Array.isArray(data.tracks)) throw new BackupError('not a backup');

  const local = new Map((await listTracks()).map((t) => [t.key, t]));
  const writes: StoredTrack[] = [];
  let added = 0;
  let updated = 0;
  for (const raw of data.tracks) {
    if (!isTrack(raw)) continue;
    const t: StoredTrack = {
      key: trackKey(raw.title, raw.artist),
      title: raw.title,
      artist: raw.artist,
      durationMs: Number(raw.durationMs) || 0,
      candidates: raw.candidates,
      selectedId: raw.candidates.some((c) => c.id === raw.selectedId) ? raw.selectedId : null,
      manual: !!raw.manual,
      fetchedAt: Number(raw.fetchedAt) || 0,
    };
    const mine = local.get(t.key);
    if (!mine) {
      added++;
    } else {
      const theirsWins = t.manual !== mine.manual ? t.manual : t.fetchedAt > mine.fetchedAt;
      if (!theirsWins) continue;
      updated++;
    }
    writes.push(t);
    local.set(t.key, t);
  }

  if (writes.length) {
    const d = await db();
    await new Promise<void>((resolve, reject) => {
      const tx = d.transaction(STORE, 'readwrite');
      const s = tx.objectStore(STORE);
      for (const t of writes) s.put(t);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  return { added, updated };
};
