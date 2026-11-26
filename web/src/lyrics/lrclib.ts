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
};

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

/** Free-text search, for the manual picker. */
export const searchQuery = (q: string) => searchApi(new URLSearchParams({ q }));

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
    (i.syncedLyrics || i.lyricsfile ? 0 : 100) +
    Math.min(Math.abs(i.duration - info.songDuration), 99);
  return [...items].sort((a, b) => score(a) - score(b));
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
