// Port of youtube-music/src/plugins/synced-lyrics/providers/LRCLib.ts, split so
// every search result can be stored (offline use) and picked by hand:
//   searchCandidates() -> all results, pickBest() -> the desktop matching rule,
//   toLyricResult() -> parsed lines.
import { jaroWinkler } from '@skyra/jaro-winkler';

import { LRC } from './parsers/lrc';
import { LyricsFile } from './parsers/lyricsfile';

import type { LyricResult, SearchSongInfo } from './types';

const BASE_URL = 'https://lrclib.net';
const TIMEOUT_MS = 15000;

export type LrclibItem = {
  id: number;
  name: string;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
  lyricsfile?: string | null;
  /** Set by LRCLIB; older stored results may not have it. */
  hasWordSync?: boolean;
};

/**
 * LRCLIB now returns a lyricsfile for every synced track, even when it only
 * carries line timings, so its presence alone does not mean word sync.
 */
export function hasWordTiming(i: LrclibItem): boolean {
  if (typeof i.hasWordSync === 'boolean') return i.hasWordSync;
  if (/<\d+:\d+\.\d+>/.test(i.syncedLyrics ?? '')) return true;
  if (!i.lyricsfile) return false;
  try {
    return LyricsFile.parse(i.lyricsfile).lines.some((l) => l.words.length > 0);
  } catch {
    return false;
  }
}

/**
 * True when the item has line timings. A lyricsfile alone doesn't count: LRCLIB
 * also sends one for plain lyrics, with `lines: []` and the text under `plain:`.
 */
export function hasLineTiming(i: LrclibItem): boolean {
  if (i.syncedLyrics?.trim()) return true;
  return !!i.lyricsfile && /^[\s-]*start_ms:\s*\d/m.test(i.lyricsfile);
}

/** Carries a machine-readable kind so the UI can translate it. */
export class LrclibError extends Error {
  constructor(
    readonly kind: 'timeout' | 'offline' | 'http' | 'format',
    readonly status?: number,
  ) {
    super(status ? `${kind} ${status}` : kind);
  }
}

const searchApi = async (query: URLSearchParams): Promise<LrclibItem[]> => {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}/api/search?${query.toString()}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const name = (e as Error).name;
    throw new LrclibError(name === 'TimeoutError' ? 'timeout' : 'offline');
  }
  if (!response.ok) {
    // HTTP/2 responses have no statusText, so report the code.
    throw new LrclibError('http', response.status);
  }
  const data = (await response.json()) as LrclibItem[];
  if (!Array.isArray(data)) {
    throw new LrclibError('format');
  }
  return data;
};

/** Every result for the song, deduplicated, in LRCLib's order. */
export async function searchCandidates(
  { title, artist, album }: SearchSongInfo,
  showLyricsEvenIfInexact = true,
): Promise<LrclibItem[]> {
  const query = new URLSearchParams({ artist_name: artist, track_name: title });
  if (album) query.set('album_name', album);

  let data = await searchApi(query);

  // Album names from the media session are often missing or differ; retry without.
  if (data.length === 0 && album) {
    query.delete('album_name');
    data = await searchApi(query);
  }

  if (data.length === 0 && showLyricsEvenIfInexact) {
    data = await searchApi(new URLSearchParams({ q: title }));
  }

  const seen = new Set<number>();
  return data.filter((i) => !seen.has(i.id) && seen.add(i.id));
}

/**
 * Manual picker search. With both fields, LRCLib matches title and artist
 * separately; if that finds nothing (or only one field is filled), it falls
 * back to a free-text search of everything typed.
 */
export async function searchFields(title: string, artist: string): Promise<LrclibItem[]> {
  if (title && artist) {
    const data = await searchApi(new URLSearchParams({ track_name: title, artist_name: artist }));
    if (data.length) return data;
  }
  return searchApi(new URLSearchParams({ q: `${title} ${artist}`.trim() }));
}

const splitArtists = (s: string) => s.split(/[&,]/g).map((i) => i.trim());

export const artistRatio = (artist: string, item: LrclibItem) => {
  let ratio = 0;
  for (const a of splitArtists(artist)) {
    for (const b of splitArtists(item.artistName)) {
      const x = a.toLowerCase();
      const y = b.toLowerCase();
      ratio = Math.max(ratio, jaroWinkler(x, y), jaroWinkler(y, x));
    }
  }
  return ratio;
};

const hasLyrics = (i: LrclibItem) => !!(i.syncedLyrics || i.lyricsfile || i.plainLyrics);

/** The same rule the desktop plugin uses to auto-select a result. */
export function pickBest(
  items: LrclibItem[],
  { artist, songDuration }: SearchSongInfo,
): LrclibItem | null {
  const closest = items
    .filter((i) => artistRatio(artist, i) > 0.9)
    .sort(
      (a, b) =>
        Math.abs(a.duration - songDuration) - Math.abs(b.duration - songDuration),
    )[0];

  if (!closest) return null;
  if (Math.abs(closest.duration - songDuration) > 15) return null;
  if (closest.instrumental || !hasLyrics(closest)) return null;
  return closest;
}

/** Candidates ordered for the picker: likely matches first, synced before plain. */
export function rankCandidates(items: LrclibItem[], info: SearchSongInfo) {
  const score = (i: LrclibItem) =>
    (artistRatio(info.artist, i) > 0.9 ? 0 : 1000) +
    (i.instrumental || !hasLyrics(i) ? 500 : 0) +
    (hasLineTiming(i) ? 0 : 100) +
    Math.min(Math.abs(i.duration - info.songDuration), 99);
  return [...items].sort((a, b) => score(a) - score(b));
}

export type SortMode = 'best' | 'duration' | 'name' | 'artist';

const titleRatio = (title: string, item: LrclibItem) => {
  const x = title.toLowerCase().trim();
  const y = item.trackName.toLowerCase().trim();
  return Math.max(jaroWinkler(x, y), jaroWinkler(y, x));
};

/**
 * Picker order. Every mode starts from the best-match ranking, so ties keep
 * that order; wordFirst then moves word-synced results to the top.
 */
export function sortCandidates(
  items: LrclibItem[],
  info: SearchSongInfo,
  mode: SortMode,
  wordFirst: boolean,
) {
  const out = rankCandidates(items, info);
  const by = (key: (i: LrclibItem) => number) => {
    const keys = new Map(out.map((i) => [i.id, key(i)]));
    out.sort((a, b) => keys.get(a.id)! - keys.get(b.id)!);
  };
  if (mode === 'duration') by((i) => Math.abs(i.duration - info.songDuration));
  else if (mode === 'name') by((i) => -titleRatio(info.title, i));
  else if (mode === 'artist') by((i) => -artistRatio(info.artist, i));
  if (wordFirst) {
    const word = new Map(out.map((i) => [i.id, hasWordTiming(i) ? 0 : 1]));
    out.sort((a, b) => word.get(a.id)! - word.get(b.id)!);
  }
  return out;
}

export function toLyricResult(item: LrclibItem): LyricResult {
  const timedLines = (() => {
    if (item.lyricsfile) {
      try {
        const parsed = LyricsFile.parse(item.lyricsfile).lines;
        if (parsed.length) return parsed;
      } catch {
        // Fall back to LRC if the lyricsfile payload cannot be parsed.
      }
    }
    if (item.syncedLyrics) return LRC.parse(item.syncedLyrics).lines;
    return undefined;
  })();

  return {
    title: item.trackName,
    artists: item.artistName.split(/[&,]/g),
    lines: timedLines,
    lyrics: item.plainLyrics ?? undefined,
  };
}
