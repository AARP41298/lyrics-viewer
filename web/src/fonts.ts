// Bundled lyric fonts (Fontsource, SIL Open Font License), so they work offline.
// Only the weights the lyrics use; each file loads only when its glyphs are needed.
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/700.css';
import '@fontsource/open-sans/500.css';
import '@fontsource/open-sans/700.css';

/** Letters that are easy to confuse in many sans-serif fonts. */
export const FONT_SAMPLE = 'ijl IJL 1 0O';

export type LyricsFont = 'system' | 'atkinson' | 'plex' | 'open-sans' | 'serif' | 'mono';

/** CSS stacks. Hangul, kana and hanzi fall through to the system fonts. */
export const LYRICS_FONTS: Record<LyricsFont, string> = {
  system: "system-ui, -apple-system, 'Roboto', sans-serif",
  atkinson: "'Atkinson Hyperlegible', system-ui, sans-serif",
  plex: "'IBM Plex Sans', system-ui, sans-serif",
  'open-sans': "'Open Sans', system-ui, sans-serif",
  serif: 'serif',
  mono: 'monospace',
};
