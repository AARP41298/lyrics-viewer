// Trimmed copy of youtube-music/src/plugins/synced-lyrics/types.ts

export type LineLyricsWord = {
  timeInMs: number;
  word: string;
};

export type LineLyrics = {
  time: string;
  timeInMs: number;
  duration: number;

  text: string;
  words?: LineLyricsWord[];
};

export interface LyricResult {
  title: string;
  artists: string[];

  lyrics?: string;
  lines?: LineLyrics[];
}

export interface SearchSongInfo {
  title: string;
  artist: string;
  album?: string | null;
  /** seconds */
  songDuration: number;
}
