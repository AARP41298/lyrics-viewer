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
