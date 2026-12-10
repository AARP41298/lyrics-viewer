import {
  hasLineTiming,
  hasWordTiming,
  LrclibError,
  pickBest,
  sortCandidates,
  searchCandidates,
  searchFields,
  toLyricResult,
  type LrclibItem,
  type SortMode,
} from './lyrics/lrclib';
import {
  canonicalize,
  romanize,
  setKoreanRomanizer,
  simplifyUnicode,
  type KoreanRomanizer,
} from './lyrics/romanize';
import { FONT_SAMPLE, LYRICS_FONTS, type LyricsFont } from './fonts';
import { resolveLang, setLang, t, type LangSetting } from './i18n';
import { buildShareText, type ShareFormat, type ShareLine } from './share';
import {
  BackupError,
  exportLibrary,
  getTrack,
  importLibrary,
  listTracks,
  putTrack,
  trackKey,
  type StoredTrack,
} from './store';
import { checkForUpdate } from './update';

import type { LineLyrics, LineLyricsWord, LyricResult, SearchSongInfo } from './lyrics/types';

// ---------- native bridge ----------

type Track = {
  title: string;
  artist: string;
  album: string | null;
  durationMs: number;
  packageName: string;
};
type Playback = { positionMs: number; speed: number; playing: boolean };

declare global {
  interface Window {
    AndroidBridge?: {
      ready(): void;
      seekTo(ms: number): void;
      play(): void;
      pause(): void;
      skipNext(): void;
      skipPrevious(): void;
      share(text: string, chooserTitle: string): void;
      openPermissionSettings(): void;
      /** Installed versionName, e.g. "0.1.0". */
      appVersion?(): string;
      /** Android system toast (bottom of the screen). */
      toast?(text: string): void;
      /** Opens the system "save as" picker; the result comes back via onExportDone. */
      exportFile?(text: string, fileName: string): void;
      /** Opens the system file picker; the result comes back via onImportReady. */
      importFile?(): void;
      /** The text of the file picked for import (once). */
      takeImport?(): string | null;
    };
    __native: {
      onTrack(t: Track | null): void;
      onPlayback(p: Playback): void;
      onPermission(p: { granted: boolean }): void;
      onExportDone(r: { ok: boolean; cancelled?: boolean }): void;
      onImportReady(r: { ok: boolean; cancelled?: boolean }): void;
    };
  }
}

// ---------- settings ----------

type UnderlineStyle = 'none' | 'static' | 'animated' | 'sweep';
const animatedUnderline = (s: UnderlineStyle) => s === 'animated' || s === 'sweep';
/** The glow behind short words held long: the animated styles, with "highlight" on. */
const glowUnderline = (s: UnderlineStyle) => animatedUnderline(s) && settings.holdGlow;

const SETTINGS_KEY = 'lyrics-viewer-settings';
const settings = {
  romanization: true,
  /** romanized line size relative to the original line */
  romanScale: 0.7,
  /** show the romanization as the main (big) line and the original below it */
  romanAsMain: true,
  /** original line size relative to the main line, used when romanAsMain */
  originalScale: 0.7,
  koreanRomanizer: 'laotouzi' as KoreanRomanizer,
  lyricsFont: 'system' as LyricsFont,
  showLyricsEvenIfInexact: true,
  /** three dots before a synced line that fade one per second until it starts */
  countdownDots: true,
  /**
   * underline under the word being sung (word-synced lyrics); animated shrinks it to its center over the word,
   * sweep sits at the word's end, is as long as the word lasts and shrinks to the right (glow: holdGlow)
   */
  underlineStyle: 'sweep' as UnderlineStyle,
  /** animated styles: upcoming words (rest of the current line and all next lines) show their underscore too */
  underlineNext: true,
  /** animated styles: short words held long glow, now and faintly ahead */
  holdGlow: true,
  /** picker order */
  pickerSort: 'best' as SortMode,
  /** picker: word-synced results first */
  pickerWordFirst: false,
  offsetMs: 0,
  /** bumped when a default changes in a way saved settings should pick up */
  version: 2,
  fontScale: 1,
  lang: 'auto' as LangSetting,
};
/** Version of the settings that were saved; 0 = nothing saved (fresh install). */
let savedVersion = 0;
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? 'null');
  if (saved && typeof saved === 'object') {
    savedVersion = typeof saved.version === 'number' ? saved.version : 1;
    Object.assign(settings, saved);
  }
} catch {
  /* private storage unavailable: keep defaults */
}
{
  // v2: "romanized lyrics as main lyrics" became the default. Settings saved
  // before that always stored false, so switch them over once.
  if (savedVersion === 1) settings.romanAsMain = true;
  // A dev-only on/off switch, replaced by underlineStyle before any release.
  delete (settings as typeof settings & { underlineShrink?: boolean }).underlineShrink;
  settings.version = 2;

  // Older versions had a "big romanization" on/off switch.
  const legacy = settings as typeof settings & { bigRomanization?: boolean };
  if (legacy.bigRomanization !== undefined) {
    if (legacy.bigRomanization) settings.romanScale = 1;
    delete legacy.bigRomanization;
  }
}
const saveSettings = () => {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* ignore */
  }
};

// ---------- DOM ----------

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const titleEl = $('title');
const artistEl = $('artist');
const lyricsEl = $('lyrics');
const permissionEl = $('permission');
const settingsEl = $('settings');
const optRomanize = $<HTMLInputElement>('opt-romanize');
const optInexact = $<HTMLInputElement>('opt-inexact');
const optCountdown = $<HTMLInputElement>('opt-countdown');
const underlineCurrent = $('underline-current');
const underlinePickerEl = $('underline-picker');
const underlineList = $('underline-list');
const optUnderlineNext = $<HTMLInputElement>('opt-underline-next');
const optHoldGlow = $<HTMLInputElement>('opt-hold-glow');
const offsetValue = $('offset-value');
const fontValue = $('font-value');
const romanValue = $('roman-value');
const romanSizeLabel = $('roman-size-label');
const optRomanMain = $<HTMLInputElement>('opt-roman-main');
const creditsEl = $('credits');
const shareEl = $('share');
const toastEl = $('toast');
const optLang = $<HTMLSelectElement>('opt-lang');
const optKoRoman = $<HTMLSelectElement>('opt-ko-roman');
const fontPickerEl = $('font-picker');
const fontList = $('font-list');
const fontCurrent = $('font-current');
const fontSample = $('font-sample');
const posEl = $('pos');
const durEl = $('dur');
const seekEl = $<HTMLInputElement>('seek');
const iconPlay = document.getElementById('icon-play')!;
const iconPause = document.getElementById('icon-pause')!;
const pickerEl = $('picker');
const pickerList = $('picker-list');
const pickerStatus = $('picker-status');
const pickerForm = $<HTMLFormElement>('picker-search');
const pickerTitle = $<HTMLInputElement>('picker-title');
const pickerArtist = $<HTMLInputElement>('picker-artist');
/** Drops focus from the search fields (closing the keyboard). */
const blurSearch = () => {
  if (pickerForm.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
};
const pickerSort = $<HTMLSelectElement>('picker-sort');
const pickerWordFirst = $<HTMLInputElement>('picker-word-first');

const RETRY_ICON =
  '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5"/></svg>';

// ---------- state ----------

let track: Track | null = null;
let stored: StoredTrack | undefined;
let trackToken = 0;
let lines: LineLyrics[] = [];
let lineEls: HTMLElement[] = [];
/** The countdown dots above each synced line. */
let lineDots: HTMLElement[] = [];
/** Line whose dots are showing, and how many (3, 2, 1). */
let countdownIdx = -1;
let countdownN = 0;
/** Per line: every word span (original and romanized) with the time it is sung. */
type TimedWord = { el: HTMLElement; t: number; end: number };
let lineWords: TimedWord[][] = [];
let currentIndex = -1;
/**
 * Lines that overlap in time (duets, echoes over the main voice) are grouped
 * and drawn inside a rounded box: per line, its group's index or -1.
 */
let lineGroup: number[] = [];
let groupEls: HTMLElement[] = [];
/** Per line: sung entirely in parentheses (an echo or backing voice). */
let lineEcho: boolean[] = [];
/** The lines lit right now, as a key, to update the classes only when it changes. */
let activeKey = '';
/** The line (or its group's box) the view keeps centered. */
let followIdx = -1;
let userScrollUntil = 0;
/** Next frame scrolls to the current line instantly, even if it didn't change. */
let forceJump = false;
const resumeFollow = () => {
  userScrollUntil = 0;
  scrollTarget = -1;
  forceJump = true;
};
let seeking = false;
/** What is on screen right now, for sharing. */
let shownResult: LyricResult | null = null;
/** text -> romanization, shared by the lyric view and sharing */
const romanCache = new Map<string, Promise<string>>();
const romanizeCached = (text: string) => {
  let p = romanCache.get(text);
  if (!p) {
    p = romanize(text).then(canonicalize);
    p.catch(() => romanCache.delete(text));
    romanCache.set(text, p);
  }
  return p;
};

// Last playback report, plus when (performance.now) we received it.
let playback: Playback = { positionMs: 0, speed: 0, playing: false };
let playbackAt = performance.now();

const positionMs = () =>
  playback.positionMs + (performance.now() - playbackAt) * playback.speed;
const lyricTimeMs = () => positionMs() + settings.offsetMs;

const songInfo = (song: Track): SearchSongInfo => ({
  title: song.title,
  artist: song.artist,
  album: song.album,
  songDuration: song.durationMs / 1000,
});

const fmt = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

// ---------- rendering ----------

const showMessage = (
  text: string,
  buttons: { label: string; icon?: string; onClick: () => void }[] = [],
) => {
  lines = [];
  lineEls = [];
  lineDots = [];
  countdownIdx = -1;
  endedIdx = -1;
  glowing.clear();
  barLines.clear();
  lineWords = [];
  currentIndex = -1;
  lineGroup = [];
  groupEls = [];
  lineEcho = [];
  activeKey = '';
  followIdx = -1;
  shownResult = null;
  lyricsEl.className = '';
  const box = Object.assign(document.createElement('div'), { className: 'message', textContent: text });
  for (const b of buttons) {
    const btn = document.createElement('button');
    btn.innerHTML = b.icon ?? '';
    btn.append(b.label);
    btn.addEventListener('click', b.onClick);
    box.append(btn);
  }
  lyricsEl.replaceChildren(box);
  lyricsEl.scrollTop = 0;
};

/**
 * When each space-separated part of a romanized line is sung. Parts map one to
 * one onto the timed words when the counts match (Korean, spaced languages);
 * otherwise each part takes the time of the original word at the same relative
 * position in the line (Japanese, Chinese, where word chunks don't line up).
 */
const romanWordTimes = (roman: string, words: LineLyricsWord[]): { text: string; t: number }[] => {
  const parts = roman.split(/\s+/).filter(Boolean);
  const spoken = words.filter((w) => w.word.trim());
  if (parts.length === spoken.length) return parts.map((text, i) => ({ text, t: spoken[i].timeInMs }));

  const starts: number[] = [];
  let srcLen = 0;
  for (const w of words) {
    starts.push(srcLen);
    srcLen += w.word.length;
  }
  let from = 0;
  return parts.map((text) => {
    const at = roman.indexOf(text, from);
    from = at + text.length;
    const ch = (at / Math.max(roman.length, 1)) * srcLen;
    let i = 0;
    while (i + 1 < starts.length && starts[i + 1] <= ch) i++;
    return { text, t: words[i].timeInMs };
  });
};

/**
 * When a word sung at t ends: when the next word starts, else when the line
 * ends (word-synced lines carry an end), else when the next line starts.
 */
const wordEndOf = (line: LineLyrics, next: LineLyrics | undefined) => {
  const starts = (line.words ?? []).map((w) => w.timeInMs);
  const lineEnd =
    Number.isFinite(line.duration) && line.duration > 0 ? line.timeInMs + line.duration : (next?.timeInMs ?? Infinity);
  return (t: number) => starts.filter((s) => s > t).reduce((a, b) => Math.min(a, b), lineEnd);
};

/**
 * Sweep underscore: it shrinks at a constant speed, so its length is the
 * word's duration at that speed. Too long for its word, it is cut to the
 * word's width and the time it can't cover becomes a glow instead.
 */
const SWEEP_EM_PER_MS = 2.5 / 1000;
const sweepLengthEm = (ms: number) => ms * SWEEP_EM_PER_MS;
/**
 * Glow gained per ms of time the underscore can't cover, and lost per ms
 * afterwards (linear). No cap: past 1 it is fully opaque and keeps growing in
 * size, so a tiny word held long (like "I") still stands out.
 */
const SWEEP_GLOW_PER_MS = 1 / 400;
/**
 * Glow amount → the --wg the CSS draws (1 = fully opaque), on a log curve:
 * a short hold (a short word sung a bit long) already shows clearly, and a very
 * long one doesn't turn into a huge cloud. The fade, linear in time, follows
 * the same curve: slow at first, quick at the end.
 */
const SWEEP_GLOW_LOG = 3;
const glowLevel = (g: number) => Math.log1p(SWEEP_GLOW_LOG * g) / Math.log1p(SWEEP_GLOW_LOG);
/** The glow builds up over this long before its word starts, as a warning that the word is held. */
const SWEEP_PREGLOW_MS = 600;
/**
 * Held words ahead (rest of the current line, next lines) show a faint glow:
 * full size (their peak, --wp) but see-through, at peak × gain opacity up to
 * the max, so even a small glow can be seen. It builds up to the real glow
 * over SWEEP_PREGLOW_MS. Part of "highlight short words with long times".
 */
const SWEEP_FUTURE_ALPHA_GAIN = 3;
const SWEEP_FUTURE_ALPHA_MAX = 0.5;
const futureAlpha = (peak: number) => Math.min(SWEEP_FUTURE_ALPHA_MAX, peak * SWEEP_FUTURE_ALPHA_GAIN);

/**
 * Fills el with one span per word. With addSpaces, words that don't already
 * end in a space are joined with one (lyricsfile words often carry their own).
 */
const appendWords = (
  el: HTMLElement,
  words: { text: string; t: number }[],
  sink: TimedWord[],
  addSpaces: boolean,
  endOf: (t: number) => number,
) => {
  words.forEach((w, i) => {
    if (addSpaces && i && !/\s$/.test(words[i - 1].text)) el.append(' ');
    // A word's own trailing space stays outside the span, so the underline
    // on the word being sung covers only its letters.
    const [, core, space] = w.text.match(/^([\s\S]*?)(\s*)$/)!; // always matches
    const span = Object.assign(document.createElement('span'), { className: 'word', textContent: core });
    // Syllables joined by a dash ("su-per-no-va") get a little room, so their
    // underscores and glows don't run into each other.
    if (!space && i < words.length - 1 && /[-‐‑–—]$/.test(core)) span.classList.add('joined');
    el.append(span);
    if (space) el.append(space);
    const end = endOf(w.t);
    // Sweep underscore length (em) for when it shows ahead of time; the CSS
    // caps it at the word's width.
    span.style.setProperty('--bl0', Number.isFinite(end) ? (sweepLengthEm(end - w.t)).toFixed(3) : '99');
    sink.push({ el: span, t: w.t, end });
  });
};

const addRomanization = async (
  el: HTMLElement,
  text: string,
  token: number,
  timed?: { words: LineLyricsWord[]; sink: TimedWord[]; endOf: (t: number) => number },
) => {
  if (!settings.romanization || !text.trim()) return;
  try {
    const roman = await romanizeCached(text);
    if (token !== trackToken) return;
    if (simplifyUnicode(roman) === simplifyUnicode(text)) return;
    const romanEl = el.querySelector<HTMLElement>('.roman')!;
    if (timed) appendWords(romanEl, romanWordTimes(roman, timed.words), timed.sink, true, timed.endOf);
    else romanEl.textContent = roman;
    el.classList.add('has-roman');
  } catch (e) {
    console.warn('romanization failed', e);
  }
};

const lineElement = () => {
  const el = document.createElement('div');
  el.className = 'line';
  const textEl = Object.assign(document.createElement('div'), { className: 'text' });
  const romanEl = Object.assign(document.createElement('div'), { className: 'roman' });
  el.append(textEl, romanEl);
  return { el, textEl };
};

/**
 * Ends the song on a silence (♪) when the last line has a real end time
 * (word-synced lyrics) and the lyrics don't already end on one, so the
 * screen doesn't sit on the last line after the singing stops. LRC lines
 * carry no end of their own, so they keep whatever the file has.
 */
const withFinalSilence = (src: LineLyrics[]): LineLyrics[] => {
  const last = src[src.length - 1];
  if (!last || !last.text.trim() || !Number.isFinite(last.duration) || last.duration <= 0) return src;
  const end = last.timeInMs + last.duration;
  const s = Math.floor(end / 1000);
  const time = `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}:${String(Math.floor((end % 1000) / 10)).padStart(2, '0')}`;
  return [...src, { time, timeInMs: end, duration: Infinity, text: '', words: [] }];
};

/** When a line really ends: word-synced lyrics carry an end, LRC lines run to the next one. */
const lineEndIn = (src: LineLyrics[], i: number) => {
  const l = src[i];
  return Number.isFinite(l.duration) && l.duration > 0 ? l.timeInMs + l.duration : (src[i + 1]?.timeInMs ?? Infinity);
};
const lineEndAt = (i: number) => lineEndIn(lines, i);

/** Shorter overlaps are just loose timing, not lines sung at the same time. */
const OVERLAP_MIN_MS = 200;
/**
 * Runs of lines that overlap in time: a line starting before the run's latest
 * end joins it. Runs of two or more lines become groups (index per line, -1
 * for the rest).
 */
const overlapGroups = (src: LineLyrics[]) => {
  const group = src.map(() => -1);
  let runStart = 0;
  let runEnd = -Infinity;
  let n = 0;
  const close = (end: number) => {
    if (end - runStart < 2) return;
    for (let i = runStart; i < end; i++) group[i] = n;
    n++;
  };
  src.forEach((line, i) => {
    if (i > 0 && line.timeInMs < runEnd - OVERLAP_MIN_MS) {
      runEnd = Math.max(runEnd, lineEndIn(src, i));
      return;
    }
    close(i);
    runStart = i;
    runEnd = lineEndIn(src, i);
  });
  close(src.length);
  return group;
};

/** "(No me mires)": the whole line in one pair of parentheses. */
const isEcho = (text: string) => {
  const s = text.trim();
  if (s.length < 2 || s[0] !== '(' || s[s.length - 1] !== ')') return false;
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')' && --depth === 0 && i < s.length - 1) return false;
  }
  return depth === 0;
};

const renderLyrics = (result: LyricResult, token: number) => {
  shownResult = result;
  lyricsEl.replaceChildren();
  currentIndex = -1;
  countdownIdx = -1;
  endedIdx = -1;
  glowing.clear();
  barLines.clear();
  activeKey = '';
  followIdx = -1;
  lineGroup = [];
  groupEls = [];
  lineEcho = [];
  lineDots = [];

  if (result.lines?.length) {
    lyricsEl.className = 'synced';
    // A new song starts at the top and follows right away, even if the old
    // one was scrolled by hand.
    lyricsEl.scrollTop = 0;
    resumeFollow();
    lines = withFinalSilence(result.lines);
    lineWords = lines.map(() => []);
    lineGroup = overlapGroups(lines);
    lineEcho = lines.map((l) => isEcho(l.text));
    lineEls = lines.map((line, idx) => {
      const { el, textEl } = lineElement();
      if (!line.text.trim()) el.classList.add('empty');
      const sink = lineWords[idx];
      const endOf = wordEndOf(line, lines[idx + 1]);
      if (line.words?.length) {
        // Same rule as the desktop plugin: only add spaces when the words
        // joined as-is don't already spell out the line.
        const joined = line.words.map((w) => w.word).join('');
        appendWords(
          textEl,
          line.words.map((w) => ({ text: w.word, t: w.timeInMs })),
          sink,
          joined.trim() !== line.text.trim(),
          endOf,
        );
      } else {
        textEl.textContent = line.text;
      }
      const dots = Object.assign(document.createElement('div'), { className: 'dots' });
      dots.setAttribute('aria-hidden', 'true');
      // Three dots; after a silence (♪, including the intro) one per second
      // of it, up to 20, so a long instrumental keeps visibly counting down.
      const prev = lines[idx - 1];
      const count =
        prev && !prev.text.trim() ? Math.min(20, Math.max(3, Math.ceil((line.timeInMs - prev.timeInMs) / 1000))) : 3;
      for (let i = 0; i < count; i++) dots.append(document.createElement('span'));
      el.prepend(dots);
      lineDots[idx] = dots;
      el.addEventListener('click', () => seekTo(line.timeInMs - settings.offsetMs));
      const g = lineGroup[idx];
      if (g >= 0) {
        if (!groupEls[g]) {
          groupEls[g] = Object.assign(document.createElement('div'), { className: 'overlap-group' });
          lyricsEl.append(groupEls[g]);
        }
        groupEls[g].append(el);
      } else {
        lyricsEl.append(el);
      }
      void addRomanization(el, line.text, token, line.words?.length ? { words: line.words, sink, endOf } : undefined);
      return el;
    });
    return;
  }

  // Unsynced: show plain lyrics, no highlighting.
  lyricsEl.className = 'plain';
  lines = [];
  lineEls = [];
  lineDots = [];
  lineWords = [];
  const warn = Object.assign(document.createElement('div'), { className: 'unsynced-warning', role: 'status' });
  warn.innerHTML =
    '<svg viewBox="0 0 24 24"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01" /></svg>';
  warn.append(t('unsyncedLyrics'));
  lyricsEl.append(warn);
  for (const text of (result.lyrics ?? '').split('\n')) {
    const { el, textEl } = lineElement();
    textEl.textContent = text || ' ';
    lyricsEl.append(el);
    void addRomanization(el, text, token);
  }
  lyricsEl.scrollTop = 0;
};

let scrollTarget = -1;

/**
 * Keeps the current line centered. Runs every frame: romanizations arrive
 * after the lines render (and text size can change), which moves lines
 * around, so the target is recomputed and followed whenever it drifts.
 */
const followCurrent = (jump: boolean) => {
  if (performance.now() < userScrollUntil) return;
  // A line in an overlap group centers its whole box (unless the box is too
  // tall to fit), so the view stays put while the group plays.
  const box = groupEls[lineGroup[followIdx]];
  const el = box && box.clientHeight < lyricsEl.clientHeight * 0.6 ? box : lineEls[followIdx];
  // Before the first line (intro, or a new song) the top of the lyrics shows.
  const target = el ? Math.round(el.offsetTop - lyricsEl.clientHeight / 2 + el.clientHeight / 2) : 0;
  if (Math.abs(target - scrollTarget) < 4 && !jump) return;
  const far = Math.abs(target - lyricsEl.scrollTop) > lyricsEl.clientHeight;
  scrollTarget = target;
  lyricsEl.scrollTo({ top: target, behavior: jump || far ? 'auto' : 'smooth' });
};

const updateControls = () => {
  const dur = track?.durationMs ?? 0;
  durEl.textContent = fmt(dur);
  if (!seeking) {
    const pos = Math.min(positionMs(), dur || Infinity);
    posEl.textContent = fmt(pos);
    seekEl.value = String(dur ? Math.round((pos / dur) * 1000) : 0);
  }
};

/**
 * Every upcoming line shows three dots (CSS); this counts down the next one.
 * They fade one at a time over its last 3 s; when the gap between it and the
 * line before is shorter, the three steps split that gap evenly, so the
 * countdown always starts at three. Silences (♪) count down too, like any line.
 */
const updateCountdown = (idx: number, t: number) => {
  let target = -1;
  let n = 0;
  const next = idx + 1;
  if (settings.countdownDots && next < lines.length && lineDots[next]) {
    const start = lines[next].timeInMs;
    const left = start - t;
    const total = lineDots[next].childElementCount; // 3, or up to 20 after a silence
    // One dot per second; a shorter gap is split evenly so it still starts full.
    // Before the first line, the gap is measured from the song's start.
    const window = Math.min(total * 1000, start - (idx >= 0 ? lines[idx].timeInMs : 0));
    if (left > 0 && window > 0) {
      target = next;
      n = left >= window ? total : Math.max(1, Math.ceil(left / (window / total)));
    }
  }
  if (target === countdownIdx && n === countdownN) return;
  // The old line goes back to the plain rule: all dots while upcoming (e.g.
  // after seeking back), none once current or sung (which fades them out).
  if (countdownIdx !== target && lineDots[countdownIdx]) showDots(lineDots[countdownIdx], Infinity);
  if (target >= 0) showDots(lineDots[target], n);
  countdownIdx = target;
  countdownN = n;
};

/**
 * A line whose real end has passed (word-synced lyrics carry end times) stops
 * glowing at once, even before the next line starts. LRC lines have no end of
 * their own (duration runs to the next line), so for them this never fires.
 */
let endedIdx = -1;
const updateEnded = (idx: number, t: number) => {
  const line = lines[idx];
  const ended = !!line && line.duration > 0 && Number.isFinite(line.duration) && t >= line.timeInMs + line.duration;
  const target = ended ? idx : -1;
  if (target === endedIdx) return;
  lineEls[endedIdx]?.classList.remove('ended');
  lineEls[target]?.classList.add('ended');
  endedIdx = target;
};

/**
 * Lyrics glow up over the second before they are sung, reaching full at their
 * start time: word by word for word-synced lines (the current and the next
 * line), the whole next line otherwise. Lines leaving that window (or skipped
 * by a seek) are reset so they don't stay lit. The glow down is the opposite:
 * the whole line at once, when it ends (see updateEnded).
 */
const GLOW_MS = 1000;
const glowAt = (start: number, t: number) => Math.min(1, Math.max(0, 1 - (start - t) / GLOW_MS));
const glowing = new Set<number>();
/** Writes only when the value changed: most words sit at 0 or 1. */
const setVar = (el: HTMLElement, name: string, v: number) => {
  const s = v.toFixed(3);
  if (el.style.getPropertyValue(name) !== s) el.style.setProperty(name, s);
};
const updateGlow = (idx: number, active: number[], t: number) => {
  const want = [...active, idx + 1];
  for (const i of glowing) {
    if (want.includes(i)) continue;
    lineEls[i]?.style.removeProperty('--glow');
    for (const w of lineWords[i] ?? []) w.el.style.removeProperty('--g');
    glowing.delete(i);
  }
  for (const i of want) {
    const el = lineEls[i];
    if (!el) continue;
    glowing.add(i);
    const words = lineWords[i];
    if (words.length) {
      for (const w of words) setVar(w.el, '--g', glowAt(w.t, t));
    } else if (i === idx + 1) {
      setVar(el, '--glow', glowAt(lines[i].timeInMs, t));
    }
  }
};

/**
 * Underlines the word being sung in a word-synced line: the word whose time
 * has come and whose end (next word, or the line's end) hasn't, in the
 * original and its romanization (which share its time). None before the
 * first word or once the line has ended. Words already sung get .sung, so the
 * "show next" option draws underscores only under the words still ahead.
 *
 * Animated: --u tracks how much of the word has been sung and the CSS
 * shortens the underscore by it, toward its center.
 * Sweep: the underscore sits at the word's end and is as long as the word
 * lasts at a constant speed (capped at the word's width). If the word lasts
 * longer than that, the extra time shows as a glow (--wg) that builds up
 * before the word starts (warning it will be held), then fades linearly from
 * the word's start; then the underscore shrinks toward the right, gone as the
 * word ends.
 */
/** Lines whose words are being updated (the lit ones). */
const barLines = new Set<number>();
const wordWidthEm = new WeakMap<HTMLElement, number>();
const resetWord = (el: HTMLElement) => {
  el.classList.remove('now', 'sung');
  el.style.removeProperty('--u');
  el.style.removeProperty('--bl');
  el.style.removeProperty('--wg');
  el.style.removeProperty('--wgr');
  el.style.removeProperty('--wga');
  wordWidthEm.delete(el);
};
/** Sweep timing for a word: underscore length (em), how long it shrinks, the time it can't cover and its glow peak. */
const sweepPlan = (el: HTMLElement, start: number, end: number) => {
  let w = wordWidthEm.get(el);
  if (w === undefined) {
    const fontSize = parseFloat(getComputedStyle(el).fontSize) || 16;
    // offsetWidth ignores the current line's zoom, so the glow peak doesn't jump at the line change.
    w = el.offsetWidth / fontSize;
    wordWidthEm.set(el, w);
  }
  const dur = end - start;
  if (!Number.isFinite(dur)) return { len: w, shrinkMs: Infinity, extra: 0, peak: 0 };
  const len = Math.min(w, sweepLengthEm(dur));
  const shrinkMs = len / SWEEP_EM_PER_MS;
  const extra = Math.max(0, dur - shrinkMs);
  return { len, shrinkMs, extra, peak: extra * SWEEP_GLOW_PER_MS };
};
/**
 * Animated with "highlight short words with long times": the same glow as
 * sweep (the time a word lasts beyond what its width covers at sweep's speed),
 * fading over that time from the word's start, while the underscore shrinks
 * to its center as usual.
 */
const holdGlowWord = (el: HTMLElement, start: number, end: number, t: number) => {
  const { extra, peak } = sweepPlan(el, start, end);
  const at = t - start;
  setVar(el, '--wg', at < extra ? glowLevel(peak * (1 - at / extra)) : 0);
};
const sweepWord = (el: HTMLElement, start: number, end: number, t: number) => {
  const { len, shrinkMs, extra, peak } = sweepPlan(el, start, end);
  const at = t - start;
  if (at < extra) {
    setVar(el, '--wg', glowLevel(peak * (1 - at / extra)));
    setVar(el, '--bl', len);
  } else {
    setVar(el, '--wg', 0);
    setVar(el, '--bl', Number.isFinite(shrinkMs) ? Math.max(0, len * (1 - (at - extra) / shrinkMs)) : len);
  }
};
/** Upcoming words (current and next line) whose glow is building up. */
let preGlowing = new Set<HTMLElement>();
const updatePreGlow = (idx: number, active: number[], t: number) => {
  const next = new Set<HTMLElement>();
  if (glowUnderline(settings.underlineStyle)) {
    for (const i of [...active, idx + 1]) {
      if (i === endedIdx) continue;
      for (const w of lineWords[i] ?? []) {
        const ahead = w.t - t;
        if (ahead <= 0 || ahead > SWEEP_PREGLOW_MS) continue;
        const { peak } = sweepPlan(w.el, w.t, w.end);
        if (peak <= 0) continue;
        preGlowWord(w.el, peak, ahead);
        next.add(w.el);
      }
    }
  }
  for (const el of preGlowing) {
    if (next.has(el)) continue;
    el.style.removeProperty('--wgr');
    el.style.removeProperty('--wga');
    if (el.classList.contains('now')) continue;
    el.style.removeProperty('--wg');
    wordWidthEm.delete(el);
  }
  preGlowing = next;
};
/** From the faint glow ahead (full size, see-through) to the real one, as its word nears. */
const preGlowWord = (el: HTMLElement, peak: number, ahead: number) => {
  const level = glowLevel(peak);
  const k = 1 - ahead / SWEEP_PREGLOW_MS;
  setVar(el, '--wgr', level);
  setVar(el, '--wga', futureAlpha(level) + (level - futureAlpha(level)) * k);
};

/**
 * Glow peak (--wp) of every word, for the faint glow ahead. Needs layout, and
 * romanized words arrive later, so a pass every half second fills in the
 * words still missing it (cleared when the style or font changes).
 */
let futureGlowAt = 0;
const updateFutureGlow = () => {
  if (!glowUnderline(settings.underlineStyle)) return;
  const now = performance.now();
  if (now - futureGlowAt < 500) return;
  futureGlowAt = now;
  for (const words of lineWords) {
    for (const w of words) {
      if (w.el.style.getPropertyValue('--wp') || !w.el.offsetWidth) continue;
      w.el.style.setProperty('--wp', glowLevel(sweepPlan(w.el, w.t, w.end).peak).toFixed(3));
    }
  }
};
const clearFutureGlow = () => {
  futureGlowAt = 0;
  for (const words of lineWords) for (const w of words) w.el.style.removeProperty('--wp');
};

const updateSungWord = (active: number[], t: number) => {
  // Lines that stopped being lit go back to plain words.
  for (const i of barLines) {
    if (active.includes(i)) continue;
    for (const w of lineWords[i] ?? []) resetWord(w.el);
    barLines.delete(i);
  }
  for (const i of active) {
    barLines.add(i);
    updateLineWords(i, t);
  }
};
const updateLineWords = (idx: number, t: number) => {
  const ended = idx === endedIdx;
  const style = settings.underlineStyle;
  for (const w of lineWords[idx] ?? []) {
    const el = w.el;
    const now = !ended && w.t <= t && t < w.end;
    const sung = ended || t >= w.end;
    if (el.classList.contains('now') !== now || el.classList.contains('sung') !== sung) {
      resetWord(el);
      el.classList.toggle('now', now);
      el.classList.toggle('sung', sung);
    }
    if (!now) continue;
    if (style === 'animated') {
      const progress = Number.isFinite(w.end) && w.end > w.t ? Math.min(1, (t - w.t) / (w.end - w.t)) : 1;
      setVar(el, '--u', progress);
      if (glowUnderline(style)) holdGlowWord(el, w.t, w.end, t);
    } else if (style === 'sweep') {
      sweepWord(el, w.t, w.end, t);
    }
  }
};

/**
 * Lines lit at time t: the latest line to start (as always, even past its
 * end, where it shows as ended), plus the earlier lines of its overlap group
 * that are still being sung.
 */
const activeLines = (idx: number, t: number) => {
  if (idx < 0) return [];
  const out = [idx];
  const g = lineGroup[idx];
  if (g >= 0) {
    for (let i = idx - 1; i >= 0 && lineGroup[i] === g; i--) if (t < lineEndAt(i)) out.unshift(i);
  }
  return out;
};

/** Keeps the first n dots; the rest fade out (last first). */
const showDots = (dots: HTMLElement, n: number) => {
  Array.from(dots.children).forEach((d, i) => d.classList.toggle('off', i >= n));
};

const tick = () => {
  if (lines.length) {
    const t = lyricTimeMs();
    let idx = -1;
    // Lines are sorted by time.
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].timeInMs <= t) idx = i;
      else break;
    }

    const active = activeLines(idx, t);
    const key = active.join(',');
    let jumped = forceJump;
    forceJump = false;
    if (idx !== currentIndex || key !== activeKey) {
      if (idx !== currentIndex) {
        // Skipping lines (a seek) scrolls at once instead of smoothly.
        jumped ||= Math.abs(idx - currentIndex) > 1;
        // An echo lights up but keeps the view on the last main line; one in
        // an overlap group brings its box into view like any line there.
        let follow = idx;
        while (follow > 0 && lineEcho[follow] && lineGroup[follow] < 0) follow--;
        followIdx = follow;
      }
      currentIndex = idx;
      activeKey = key;
      lineEls.forEach((el, i) => {
        const lit = active.includes(i);
        el.classList.toggle('previous', i < idx && !lit);
        el.classList.toggle('current', lit);
      });
      groupEls.forEach((g, n) => g.classList.toggle('active', active.some((i) => lineGroup[i] === n)));
    }
    followCurrent(jumped);
    updateCountdown(idx, t);
    updateEnded(idx, t);
    updateGlow(idx, active, t);
    updateSungWord(active, t);
    updatePreGlow(idx, active, t);
    updateFutureGlow();
  }
  updateControls();
  requestAnimationFrame(tick);
};

// ---------- lyrics loading + offline store ----------

const errorText = (e: unknown) => {
  if (e instanceof LrclibError) {
    if (e.kind === 'timeout') return t('errTimeout');
    if (e.kind === 'offline') return t('errOffline');
    if (e.kind === 'http') return t('errHttp', { status: e.status ?? '?' });
  }
  return t('errOther', { msg: (e as Error).message });
};

const mergeCandidates = (old: LrclibItem[], fresh: LrclibItem[]) => {
  const byId = new Map(old.map((i) => [i.id, i]));
  for (const i of fresh) byId.set(i.id, i);
  return [...byId.values()];
};

const showStored = (s: StoredTrack, token: number) => {
  const item = s.candidates.find((c) => c.id === s.selectedId);
  if (item) {
    renderLyrics(toLyricResult(item), token);
    return;
  }
  if (s.candidates.length) {
    showMessage(t('noExactMatch', { n: s.candidates.length }), [
      { label: t('chooseLyrics'), onClick: openPicker },
    ]);
  } else {
    showMessage(t('noLyrics'), [
      { label: t('searchAgain'), icon: RETRY_ICON, onClick: () => track && loadLyrics(track, true) },
      { label: t('searchManually'), onClick: openPicker },
    ]);
  }
};

/**
 * Saved results are shown straight away (and work offline). LRCLib is only
 * queried for songs never seen before, or when `refresh` is requested.
 */
const loadLyrics = async (song: Track, refresh = false) => {
  const token = ++trackToken;
  const key = trackKey(song.title, song.artist);

  stored = await getTrack(key);
  if (token !== trackToken) return;

  if (stored && !refresh) {
    showStored(stored, token);
    return;
  }
  if (!stored) showMessage(t('searching'));

  try {
    const info = songInfo(song);
    const fresh = await searchCandidates(info, settings.showLyricsEvenIfInexact);
    if (token !== trackToken) return;

    const candidates = mergeCandidates(stored?.candidates ?? [], fresh);
    const best = pickBest(fresh, info);
    stored = {
      key,
      title: song.title,
      artist: song.artist,
      durationMs: song.durationMs,
      candidates,
      selectedId: stored?.manual ? stored.selectedId : (best?.id ?? null),
      manual: stored?.manual ?? false,
      fetchedAt: Date.now(),
    };
    await putTrack(stored);
    if (token !== trackToken) return;
    showStored(stored, token);
  } catch (e) {
    if (token !== trackToken) return;
    const msg = errorText(e);
    if (stored) {
      // Keep showing what we have; just report the failed refresh.
      showStored(stored, token);
      pickerStatus.textContent = msg;
      return;
    }
    showMessage(t('couldNotLoad', { msg }), [
      { label: t('retry'), icon: RETRY_ICON, onClick: () => track && loadLyrics(track) },
    ]);
  }
};

// ---------- picker ----------

const badges = (i: LrclibItem) => {
  const out: [string, string][] = [];
  if (i.instrumental) out.push(['', t('badgeInstrumental')]);
  else if (hasWordTiming(i)) out.push(['word', t('badgeWord')]);
  else if (hasLineTiming(i)) out.push(['synced', t('badgeSynced')]);
  else if (i.plainLyrics) out.push(['plain', t('badgePlain')]);
  else out.push(['', t('badgeNone')]);
  return out;
};

/** Read-only lyrics with romanization (library view and picker preview). */
/**
 * Silences inside a synced song: runs of empty timed lines between the first
 * and the last sung line. The intro (the parser adds an empty line at 0:00)
 * and an empty end marker don't count, or every version would have some.
 */
const countSilences = (lines: LineLyrics[]) => {
  const sung = lines.map((l) => !!l.text.trim());
  const last = sung.lastIndexOf(true);
  let n = 0;
  for (let i = sung.indexOf(true) + 1; i < last; i++) if (!sung[i] && sung[i - 1]) n++;
  return n;
};

/** " · ♪ 2" for synced results (♪ 0 included, to tell versions apart); "" otherwise. */
const silenceLabel = (item: LrclibItem) => {
  if (item.instrumental) return '';
  try {
    const lines = toLyricResult(item).lines;
    return lines?.length ? ` · ♪ ${countSilences(lines)}` : '';
  } catch {
    return '';
  }
};

const appendLyricLines = (container: HTMLElement, item: LrclibItem) => {
  const result = toLyricResult(item);
  const timed = !!result.lines?.length;
  const texts = timed ? result.lines!.map((l) => l.text) : (result.lyrics ?? '').split('\n');
  for (const text of texts) {
    const el = Object.assign(document.createElement('div'), { className: 'lib-line' });
    // An empty timed line is a silence: show ♪ like the main view does.
    // In plain lyrics an empty line is just a verse break.
    const silence = timed && !text.trim();
    if (silence) el.classList.add('silence');
    const textEl = Object.assign(document.createElement('div'), { className: 'text', textContent: silence ? '♪' : text || ' ' });
    const romanEl = Object.assign(document.createElement('div'), { className: 'roman' });
    el.append(textEl, romanEl);
    container.append(el);
    if (settings.romanization && text.trim()) {
      romanizeCached(text)
        .then((roman) => {
          if (simplifyUnicode(roman) !== simplifyUnicode(text)) romanEl.textContent = roman;
        })
        .catch(() => {});
    }
  }
};

const renderPicker = () => {
  pickerList.replaceChildren();
  if (!track || !stored) {
    pickerStatus.textContent = track ? t('loading') : t('nothingPlaying');
    return;
  }
  const info = songInfo(track);
  const ranked = sortCandidates(stored.candidates, info, settings.pickerSort, settings.pickerWordFirst);
  if (!ranked.length) pickerStatus.textContent ||= t('noSaved');

  for (const item of ranked) {
    const btn = document.createElement('button');
    btn.className = 'cand' + (item.id === stored.selectedId ? ' selected' : '');
    const delta = Math.round(item.duration - info.songDuration);
    const t = Object.assign(document.createElement('div'), { className: 't', textContent: item.trackName });
    const m = Object.assign(document.createElement('div'), {
      className: 'm',
      textContent: `${item.artistName}${item.albumName ? ` · ${item.albumName}` : ''} · ${fmt(item.duration * 1000)}${
        info.songDuration ? ` (${delta >= 0 ? '+' : ''}${delta}s)` : ''
      }${silenceLabel(item)}`,
    });
    // Small badges pinned to the card's top-right corner; a label too long
    // for one scrolls inside it (see fitBadges).
    const b = Object.assign(document.createElement('div'), { className: 'corner-tags' });
    for (const [cls, label] of badges(item)) {
      const badge = Object.assign(document.createElement('span'), { className: `badge fit ${cls}` });
      badge.append(Object.assign(document.createElement('span'), { textContent: label }));
      b.append(badge);
    }
    // First four lines, enough to tell versions apart. Synced-only results
    // fall back to their LRC text with the [mm:ss.xx] tags removed.
    const source = item.plainLyrics || (item.syncedLyrics ?? '').replace(/\[[^\]]*\]|<[^>]*>/g, '');
    const firstLines = source.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 4);
    const p = Object.assign(document.createElement('div'), { className: 'preview' });
    for (const line of firstLines) p.append(Object.assign(document.createElement('div'), { textContent: line }));
    btn.append(t, m, b, p);
    btn.addEventListener('click', () => openPreview(item, m.textContent ?? ''));
    pickerList.append(btn);
  }
  // Measured on the next frame: the list may still be hidden right now.
  requestAnimationFrame(() => fitBadges(pickerList));
};

/** Badges whose label is wider than the badge slide back and forth to show all of it. */
const fitBadges = (root: HTMLElement) => {
  for (const badge of root.querySelectorAll<HTMLElement>('.badge.fit')) {
    const label = badge.firstElementChild as HTMLElement | null;
    if (!label) continue;
    const over = label.scrollWidth - badge.clientWidth;
    badge.classList.toggle('scroll', over > 1);
    if (over > 1) {
      badge.style.setProperty('--shift', `-${over}px`);
      // About 25px per second, so long and short labels read at the same pace.
      badge.style.setProperty('--dur', `${(2 + over / 25).toFixed(1)}s`);
    }
  }
};

/**
 * Picks `item` for the song saved under `key`. That may no longer be the
 * song playing (the preview stays open across a song change); then the
 * choice is only saved, and shows the next time that song plays.
 */
const choose = async (item: LrclibItem, key: string) => {
  const target = stored?.key === key ? stored : await getTrack(key);
  if (!target) return;
  target.selectedId = item.id;
  target.manual = true;
  await putTrack(target);
  previewEl.hidden = true;
  pickerEl.hidden = true;
  if (target === stored) showStored(stored, ++trackToken);
};

// ---------- picker preview ----------
// A quick read of a result before it replaces the lyrics on the main screen.

const previewEl = $('preview');
const previewBody = $('preview-body');
let previewItem: LrclibItem | null = null;
/** Key of the song the preview was opened for. */
let previewKey = '';

const openPreview = (item: LrclibItem, meta: string) => {
  if (!stored) return;
  previewItem = item;
  previewKey = stored.key;
  $('preview-title').textContent = item.trackName;
  $('preview-meta').textContent = meta;
  const badgesEl = $('preview-badges');
  badgesEl.replaceChildren();
  for (const [cls, label] of badges(item)) {
    badgesEl.append(Object.assign(document.createElement('span'), { className: `badge ${cls}`, textContent: label }));
  }
  previewBody.replaceChildren();
  previewBody.scrollTop = 0;
  if (item.instrumental || (!item.plainLyrics && !item.syncedLyrics)) {
    previewBody.append(
      Object.assign(document.createElement('div'), {
        className: 'small',
        textContent: t(item.instrumental ? 'badgeInstrumental' : 'badgeNone'),
      }),
    );
  } else {
    appendLyricLines(previewBody, item);
  }
  const current = item.id === stored?.selectedId;
  const use = $<HTMLButtonElement>('preview-use');
  use.textContent = t(current ? 'usingLyrics' : 'useLyrics');
  use.disabled = current;
  previewEl.hidden = false;
};

$('preview-use').addEventListener('click', () => {
  if (previewItem) void choose(previewItem, previewKey);
});
$('preview-back').addEventListener('click', () => (previewEl.hidden = true));
$('preview-close').addEventListener('click', () => {
  previewEl.hidden = true;
  pickerEl.hidden = true;
});
previewEl.addEventListener('click', (e) => {
  if (e.target === previewEl) previewEl.hidden = true;
});

function openPicker() {
  pickerStatus.textContent = '';
  pickerTitle.value = track?.title ?? '';
  pickerArtist.value = track?.artist ?? '';
  renderPicker();
  pickerEl.hidden = false;
}

pickerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const title = pickerTitle.value.trim();
  const artist = pickerArtist.value.trim();
  const q = `${title} ${artist}`.trim();
  if (!q || !track) return;
  blurSearch();
  pickerStatus.textContent = t('searchingShort');
  const key = trackKey(track.title, track.artist);
  try {
    const results = await searchFields(title, artist);
    if (!track || trackKey(track.title, track.artist) !== key) return;
    stored ??= {
      key,
      title: track.title,
      artist: track.artist,
      durationMs: track.durationMs,
      candidates: [],
      selectedId: null,
      manual: false,
      fetchedAt: Date.now(),
    };
    stored.candidates = mergeCandidates(stored.candidates, results);
    await putTrack(stored);
    pickerStatus.textContent = t('resultsSaved', { n: results.length, q });
  } catch (err) {
    pickerStatus.textContent = errorText(err);
  }
  renderPicker();
});

$('picker-close').addEventListener('click', () => (pickerEl.hidden = true));
pickerSort.value = settings.pickerSort;
pickerWordFirst.checked = settings.pickerWordFirst;
pickerSort.addEventListener('change', () => {
  settings.pickerSort = pickerSort.value as SortMode;
  saveSettings();
  renderPicker();
  pickerList.scrollTop = 0;
});
pickerWordFirst.addEventListener('change', () => {
  settings.pickerWordFirst = pickerWordFirst.checked;
  saveSettings();
  renderPicker();
  pickerList.scrollTop = 0;
});
// The compact "typing" layout only fits while the keyboard is up. Closing the
// keyboard with Back leaves the box focused, so drop focus (and the layout)
// once the window grows back, or as soon as the results are touched.
let heightBeforeKeyboard = 0;
let keyboardShown = false;
// focusin/focusout on the form, so moving between the two fields doesn't
// flicker the layout.
pickerForm.addEventListener('focusin', (e) => {
  if (pickerForm.contains(e.relatedTarget as Node)) return;
  heightBeforeKeyboard = innerHeight;
  keyboardShown = false;
  pickerEl.classList.add('typing');
});
pickerForm.addEventListener('focusout', (e) => {
  if (!pickerForm.contains(e.relatedTarget as Node)) pickerEl.classList.remove('typing');
});
addEventListener('resize', () => {
  if (!pickerForm.contains(document.activeElement)) return;
  if (innerHeight < heightBeforeKeyboard - 80) keyboardShown = true;
  else if (keyboardShown) blurSearch();
});
pickerList.addEventListener('touchstart', blurSearch, { passive: true });
// Close on a backdrop tap only if the press also started on the backdrop:
// focusing the search box moves the sheet mid-tap, and that tap must not
// count as "outside".
let pressOnBackdrop = false;
pickerEl.addEventListener('pointerdown', (e) => (pressOnBackdrop = e.target === pickerEl));
pickerEl.addEventListener('click', (e) => {
  if (e.target === pickerEl && pressOnBackdrop) pickerEl.hidden = true;
});
$('source-btn').addEventListener('click', openPicker);

// ---------- header menu ----------

const menuEl = $('menu');
const setMenu = (open: boolean) => {
  menuEl.hidden = !open;
  $('menu-btn').setAttribute('aria-expanded', String(open));
};
$('menu-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  setMenu(menuEl.hidden);
});
// Any item, or any tap elsewhere, closes it. Items keep their own handlers.
document.addEventListener('click', () => setMenu(false));

// ---------- saved lyrics library ----------

const libraryEl = $('library');
const libraryList = $('library-list');
const libraryView = $('library-view');
const libraryStatus = $('library-status');
const libraryQuery = $<HTMLInputElement>('library-query');
const libraryTitle = $('library-title');
const libraryBack = $('library-back');
let savedTracks: StoredTrack[] = [];
/** The saved song open in the library, or null while the list shows. */
let libraryOpenTrack: StoredTrack | null = null;

const showLibraryList = () => {
  libraryOpenTrack = null;
  libraryTitle.textContent = t('savedLyrics');
  libraryBack.hidden = true;
  libraryView.hidden = true;
  libraryList.hidden = false;
  libraryQuery.hidden = false;
  const q = libraryQuery.value.trim().toLowerCase();
  const shown = savedTracks.filter((s) => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q));
  libraryStatus.textContent = savedTracks.length ? t('savedCount', { n: shown.length }) : t('noSavedSongs');
  libraryList.replaceChildren();
  for (const s of shown) {
    const item = s.candidates.find((c) => c.id === s.selectedId);
    const btn = Object.assign(document.createElement('button'), { className: 'cand' });
    if (track && trackKey(track.title, track.artist) === s.key) btn.classList.add('selected');
    const title = Object.assign(document.createElement('div'), { className: 't', textContent: s.title });
    const meta = Object.assign(document.createElement('div'), {
      className: 'm',
      textContent: `${s.artist}${s.durationMs ? ` · ${fmt(s.durationMs)}` : ''}`,
    });
    const b = document.createElement('div');
    const tags: [string, string][] = item ? badges(item) : [['', t('badgeNone')]];
    for (const [cls, label] of tags) {
      b.append(Object.assign(document.createElement('span'), { className: `badge ${cls}`, textContent: label }));
    }
    btn.append(title, meta, b);
    btn.addEventListener('click', () => showLibraryTrack(s));
    libraryList.append(btn);
  }
};

/** Read-only view of a saved song's chosen lyrics, with romanization. */
const showLibraryTrack = (s: StoredTrack) => {
  libraryOpenTrack = s;
  libraryTitle.textContent = s.title;
  libraryBack.hidden = false;
  libraryList.hidden = true;
  libraryQuery.hidden = true;
  libraryView.hidden = false;
  libraryView.replaceChildren();
  libraryView.scrollTop = 0;
  libraryStatus.textContent = s.artist;

  const item = s.candidates.find((c) => c.id === s.selectedId);
  if (!item) {
    libraryView.append(Object.assign(document.createElement('div'), { className: 'small', textContent: t('noLyricsChosen') }));
    return;
  }
  appendLyricLines(libraryView, item);
};

const reloadLibrary = async () => {
  savedTracks = (await listTracks()).sort((a, b) => b.fetchedAt - a.fetchedAt);
  showLibraryList();
};
$('library-btn').addEventListener('click', async () => {
  libraryQuery.value = '';
  await reloadLibrary();
  libraryEl.hidden = false;
});
libraryQuery.addEventListener('input', showLibraryList);
libraryBack.addEventListener('click', showLibraryList);
$('library-close').addEventListener('click', () => (libraryEl.hidden = true));
libraryEl.addEventListener('click', (e) => {
  if (e.target === libraryEl) libraryEl.hidden = true;
});

// ---------- library backup (export / import) ----------
// The library lives in this WebView's IndexedDB, which is lost with the phone.
// A JSON backup through the system file picker can go to Drive, Downloads, etc.

const libraryMenu = $('library-menu');
const setLibraryMenu = (open: boolean) => {
  // The list offers backup; an open song offers sharing that song.
  const viewing = !!libraryOpenTrack;
  $('library-share').hidden = !viewing;
  $('library-export').hidden = viewing;
  $('library-import').hidden = viewing;
  libraryMenu.hidden = !open;
  $('library-menu-btn').setAttribute('aria-expanded', String(open));
};
$('library-menu-btn').addEventListener('click', (e) => {
  e.stopPropagation();
  setLibraryMenu(libraryMenu.hidden);
});
document.addEventListener('click', () => setLibraryMenu(false));

$('library-share').addEventListener('click', () => {
  const s = libraryOpenTrack;
  const item = s?.candidates.find((c) => c.id === s.selectedId);
  if (!s || !item) return toast(t('nothingToShare'));
  void shareLyrics(toLyricResult(item), s.title, s.artist, () => libraryOpenTrack === s && !libraryEl.hidden);
});

let exportCount = 0;
$('library-export').addEventListener('click', async () => {
  const { json, count } = await exportLibrary();
  if (!count) return toast(t('exportEmpty'));
  exportCount = count;
  const d = new Date();
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const fileName = `lyrics-viewer-backup-${day}.json`;
  if (window.AndroidBridge?.exportFile) {
    window.AndroidBridge.exportFile(json, fileName);
  } else {
    // Plain browser (dev): download it.
    const a = Object.assign(document.createElement('a'), {
      href: URL.createObjectURL(new Blob([json], { type: 'application/json' })),
      download: fileName,
    });
    a.click();
    URL.revokeObjectURL(a.href);
    toast(t('exportDone', { n: count }));
  }
});

const runImport = async (text: string | null) => {
  if (text == null) return toast(t('importFailed'));
  try {
    const { added, updated } = await importLibrary(text);
    toast(added || updated ? t('importDone', { added, updated }) : t('importNothing'));
    await reloadLibrary();
    // The song playing now may have just gained (or changed) lyrics.
    if (track?.title && (added || updated)) {
      const now = await getTrack(trackKey(track.title, track.artist));
      if (now && (now.selectedId !== stored?.selectedId || now.fetchedAt !== stored?.fetchedAt)) void loadLyrics(track);
    }
  } catch (e) {
    toast(t(e instanceof BackupError ? 'importInvalid' : 'importFailed'));
  }
};
$('library-import').addEventListener('click', () => {
  if (window.AndroidBridge?.importFile) return window.AndroidBridge.importFile();
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'application/json,.json' });
  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    if (file) await runImport(await file.text().catch(() => null));
  });
  input.click();
});

// ---------- media controls ----------

function seekTo(ms: number) {
  const target = Math.max(0, ms);
  window.AndroidBridge?.seekTo(target);
  // Seeking is a request to see that spot: drop any manual-scroll pause.
  resumeFollow();
  // Optimistic: the real state follows via onPlayback.
  playback = { ...playback, positionMs: target };
  playbackAt = performance.now();
}

$('playpause').addEventListener('click', () =>
  playback.playing ? window.AndroidBridge?.pause() : window.AndroidBridge?.play(),
);
$('prev').addEventListener('click', () => window.AndroidBridge?.skipPrevious());
$('next').addEventListener('click', () => window.AndroidBridge?.skipNext());
seekEl.addEventListener('input', () => {
  seeking = true;
  posEl.textContent = fmt((Number(seekEl.value) / 1000) * (track?.durationMs ?? 0));
});
seekEl.addEventListener('change', () => {
  seeking = false;
  seekTo((Number(seekEl.value) / 1000) * (track?.durationMs ?? 0));
});

// ---------- native callbacks ----------

// ---------- sharing ----------

let toastTimer = 0;
const toast = (text: string) => {
  toastEl.textContent = text;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (toastEl.hidden = true), 2500);
};

type PendingShare = { title: string; artist: string; lines: ShareLine[] };
let pendingShare: PendingShare | null = null;

const sendShare = (p: PendingShare, format: ShareFormat | null) => {
  const text = buildShareText({ title: p.title, artist: p.artist, lines: p.lines, format, footer: t('sharedBy') });
  window.AndroidBridge?.share(text, t('shareTitle'));
};

/**
 * Share any lyrics: the song on screen or one from the library.
 * `stillWanted` lets the caller drop the share if the user moved on while
 * the romanization was being prepared.
 */
const shareLyrics = async (
  result: LyricResult,
  title: string,
  artist: string,
  stillWanted: () => boolean = () => true,
) => {
  const texts = result.lines?.length
    ? result.lines.map((l) => l.text)
    : (result.lyrics ?? '').split('\n');

  toast(t('preparing'));
  // Romanize everything (cached from the view when possible), even when the
  // romanization setting is off: the format is chosen per share.
  const lines = await Promise.all(
    texts.map(async (text) => ({
      text,
      roman: text.trim() ? await romanizeCached(text).catch(() => text) : '',
    })),
  );
  if (!stillWanted()) return;
  toastEl.hidden = true;

  const share = { title, artist, lines };
  const needsRoman = lines.some(
    (l) => l.text.trim() && simplifyUnicode(l.roman) !== simplifyUnicode(l.text),
  );
  if (!needsRoman) {
    sendShare(share, null);
    return;
  }
  pendingShare = share;
  shareEl.hidden = false;
};

$('share-btn').addEventListener('click', () => {
  const result = shownResult;
  if (!result) {
    toast(t('nothingToShare'));
    return;
  }
  void shareLyrics(
    result,
    track?.title ?? result.title ?? '',
    track?.artist ?? result.artists.join(', ') ?? '',
    () => result === shownResult,
  );
});

shareEl.querySelectorAll<HTMLButtonElement>('[data-format]').forEach((b) =>
  b.addEventListener('click', () => {
    shareEl.hidden = true;
    if (pendingShare) sendShare(pendingShare, b.dataset.format as ShareFormat);
    pendingShare = null;
  }),
);
$('share-close').addEventListener('click', () => (shareEl.hidden = true));
shareEl.addEventListener('click', (e) => {
  if (e.target === shareEl) shareEl.hidden = true;
});

window.__native = {
  onTrack(song) {
    track = song;
    stored = undefined;
    titleEl.textContent = song?.title || t('nothingPlaying');
    artistEl.textContent = song?.artist ?? '';
    if (!pickerEl.hidden) pickerEl.hidden = true;
    // The preview stays open: it belongs to the song it was opened for (see choose).
    if (!song || !song.title) {
      trackToken++;
      showMessage(t('playSomething'));
      return;
    }
    void loadLyrics(song);
  },
  onPlayback(p) {
    playback = p;
    playbackAt = performance.now();
    iconPlay.toggleAttribute('hidden', p.playing);
    iconPause.toggleAttribute('hidden', !p.playing);
  },
  onPermission({ granted }) {
    permissionEl.hidden = granted;
  },
  onExportDone({ ok, cancelled }) {
    if (!cancelled) toast(ok ? t('exportDone', { n: exportCount }) : t('exportFailed'));
  },
  onImportReady({ ok, cancelled }) {
    if (cancelled) return;
    void runImport(ok ? (window.AndroidBridge?.takeImport?.() ?? null) : null);
  },
};

// ---------- settings UI ----------

/** Underscore style on the page; "show next" only exists for the animated styles. */
const applyUnderline = () => {
  const animated = animatedUnderline(settings.underlineStyle);
  // On #lyrics rather than <body>, so the picker's previews (each carrying its own) don't inherit it.
  lyricsEl.dataset.underline = settings.underlineStyle;
  lyricsEl.toggleAttribute('data-glow', glowUnderline(settings.underlineStyle));
  for (const b of underlineList.querySelectorAll<HTMLElement>('.underline-option')) {
    b.toggleAttribute('data-glow', glowUnderline(b.dataset.underline as UnderlineStyle));
  }
  document.body.classList.toggle('underline-next', animated && settings.underlineNext);
  // The picker's previews follow it live (their own class: <body>'s only counts the chosen style).
  underlineList.classList.toggle('show-next', settings.underlineNext);
  // Per-frame values belong to the old style.
  for (const i of barLines) for (const w of lineWords[i] ?? []) resetWord(w.el);
  barLines.clear();
  clearFutureGlow();
  document.documentElement.style.setProperty('--future-alpha-gain', String(SWEEP_FUTURE_ALPHA_GAIN));
  document.documentElement.style.setProperty('--future-alpha-max', String(SWEEP_FUTURE_ALPHA_MAX));
};

const underlineLabel = (s: UnderlineStyle) =>
  t(({ none: 'underlineNone', static: 'underlineStatic', animated: 'underlineAnimated', sweep: 'underlineSweep' } as const)[s]);

const applySettingsUi = () => {
  optRomanize.checked = settings.romanization;
  optInexact.checked = settings.showLyricsEvenIfInexact;
  optCountdown.checked = settings.countdownDots;
  underlineCurrent.textContent = underlineLabel(settings.underlineStyle);
  optUnderlineNext.checked = settings.underlineNext;
  optHoldGlow.checked = settings.holdGlow;
  optLang.value = settings.lang;
  optKoRoman.value = settings.koreanRomanizer;
  fontCurrent.textContent = fontLabel(settings.lyricsFont);
  fontCurrent.style.fontFamily = fontSample.style.fontFamily = LYRICS_FONTS[settings.lyricsFont] ?? LYRICS_FONTS.system;
  fontSample.textContent = FONT_SAMPLE;
  offsetValue.textContent = `${settings.offsetMs >= 0 ? '+' : ''}${(settings.offsetMs / 1000).toFixed(2)}s`;
  fontValue.textContent = `${Math.round(settings.fontScale * 100)}%`;
  const root = document.documentElement.style;
  const secondary = settings.romanAsMain ? settings.originalScale : settings.romanScale;
  romanValue.textContent = `${Math.round(secondary * 100)}%`;
  root.setProperty('--original-scale', String(settings.originalScale));
  optRomanMain.checked = settings.romanAsMain;
  document.body.classList.toggle('roman-main', settings.romanAsMain);
  document.body.classList.toggle('countdown-dots', settings.countdownDots);
  applyUnderline();
  // The second stepper sizes whichever line is secondary.
  romanSizeLabel.textContent = t(settings.romanAsMain ? 'originalSize' : 'romanSize');
  root.setProperty('--roman-scale', String(settings.romanScale));
  root.setProperty('--font-scale', String(settings.fontScale));
  root.setProperty('--lyrics-font', LYRICS_FONTS[settings.lyricsFont] ?? LYRICS_FONTS.system);
};

$('settings-btn').addEventListener('click', () => (settingsEl.hidden = false));
$('settings-close').addEventListener('click', () => (settingsEl.hidden = true));
settingsEl.addEventListener('click', (e) => {
  if (e.target === settingsEl) settingsEl.hidden = true;
});
optRomanize.addEventListener('change', () => {
  settings.romanization = optRomanize.checked;
  saveSettings();
  if (track) void loadLyrics(track);
});
optInexact.addEventListener('change', () => {
  settings.showLyricsEvenIfInexact = optInexact.checked;
  saveSettings();
});
optCountdown.addEventListener('change', () => {
  settings.countdownDots = optCountdown.checked;
  saveSettings();
  document.body.classList.toggle('countdown-dots', settings.countdownDots);
});
/**
 * Underscore style picker: every option loops two sample lines in its own
 * style, driven by the same per-word code as the lyrics. The timing is taken
 * from two real word-synced lines (made-up words of the same lengths): long
 * words sung fast, so the underscores are shorter than the words, and the
 * last word is held a little, so sweep shows some glow.
 */
const UNDERLINE_STYLES: UnderlineStyle[] = ['none', 'static', 'animated', 'sweep'];
const UNDERLINE_SAMPLE: [string, number, number][][] = [
  [
    ["Here's", 0, 313],
    ['the', 313, 463],
    ['moonlight', 463, 2042],
  ],
  [
    ['And', 2042, 2462],
    ["we'd", 2462, 3008],
    ['follow', 3008, 4546],
  ],
];
/** Silence before the first word (room for the pre-glow) and after the last one. */
const UNDERLINE_LEAD_MS = 800;
const UNDERLINE_LOOP_MS = UNDERLINE_LEAD_MS + 4546 + 1000;
let underlinePreviews: { style: UnderlineStyle; words: { el: HTMLElement; t: number; end: number }[] }[] = [];
let underlineAnim = 0;
/** When the loop started: opening the picker or flipping "show next" plays it from the top. */
let underlineLoopStart = 0;
const previewUnderlineFrame = (now: number) => {
  const t = (Math.max(0, now - underlineLoopStart) % UNDERLINE_LOOP_MS) - UNDERLINE_LEAD_MS;
  for (const { style, words } of underlinePreviews) {
    for (const w of words) {
      const el = w.el;
      const isNow = w.t <= t && t < w.end;
      el.classList.toggle('now', isNow);
      el.classList.toggle('sung', t >= w.end);
      // Same as updateSungWord / updatePreGlow / updateFutureGlow on the
      // lyrics. The glow only shows with data-glow, so the values it leaves
      // don't matter when off.
      if (isNow) {
        el.style.removeProperty('--wgr');
        el.style.removeProperty('--wga');
        if (style === 'animated') {
          setVar(el, '--u', (t - w.t) / (w.end - w.t));
          if (glowUnderline(style)) holdGlowWord(el, w.t, w.end, t);
        } else if (style === 'sweep') {
          sweepWord(el, w.t, w.end, t);
        }
        continue;
      }
      el.style.removeProperty('--u');
      el.style.removeProperty('--bl');
      el.style.removeProperty('--wg');
      const ahead = w.t - t;
      const peak = glowUnderline(style) && ahead > 0 ? sweepPlan(el, w.t, w.end).peak : 0;
      if (peak > 0 && !el.style.getPropertyValue('--wp')) el.style.setProperty('--wp', glowLevel(peak).toFixed(3));
      if (peak > 0 && ahead <= SWEEP_PREGLOW_MS) {
        preGlowWord(el, peak, ahead);
      } else {
        el.style.removeProperty('--wgr');
        el.style.removeProperty('--wga');
      }
    }
  }
  underlineAnim = requestAnimationFrame(previewUnderlineFrame);
};
const closeUnderlinePicker = () => {
  underlinePickerEl.hidden = true;
  cancelAnimationFrame(underlineAnim);
  underlineList.replaceChildren();
  underlinePreviews = [];
};
const renderUnderlineList = () => {
  underlineList.replaceChildren();
  underlinePreviews = [];
  for (const style of UNDERLINE_STYLES) {
    const btn = document.createElement('button');
    btn.className = 'font-option underline-option' + (style === settings.underlineStyle ? ' selected' : '');
    btn.dataset.underline = style;
    btn.toggleAttribute('data-glow', glowUnderline(style));
    const name = Object.assign(document.createElement('div'), { className: 'name', textContent: underlineLabel(style) });
    const sample = Object.assign(document.createElement('div'), { className: 'sample' });
    const words = UNDERLINE_SAMPLE.flatMap((line) => {
      const lineEl = document.createElement('div');
      sample.append(lineEl);
      return line.map(([text, t, end], i) => {
        if (i) lineEl.append(' ');
        const el = Object.assign(document.createElement('span'), { className: 'word', textContent: text });
        // Sweep's underscore length before the word starts, as on the lyrics.
        el.style.setProperty('--bl0', sweepLengthEm(end - t).toFixed(3));
        lineEl.append(el);
        return { el, t, end };
      });
    });
    underlinePreviews.push({ style, words });
    btn.append(name, sample);
    btn.addEventListener('click', () => {
      settings.underlineStyle = style;
      saveSettings();
      applySettingsUi();
      closeUnderlinePicker();
    });
    underlineList.append(btn);
  }
};
$('underline-btn').addEventListener('click', () => {
  renderUnderlineList();
  underlinePickerEl.hidden = false;
  underlineLoopStart = performance.now();
  cancelAnimationFrame(underlineAnim);
  underlineAnim = requestAnimationFrame(previewUnderlineFrame);
});
$('underline-close').addEventListener('click', closeUnderlinePicker);
underlinePickerEl.addEventListener('click', (e) => {
  if (e.target === underlinePickerEl) closeUnderlinePicker();
});
optUnderlineNext.addEventListener('change', () => {
  settings.underlineNext = optUnderlineNext.checked;
  saveSettings();
  applyUnderline();
  underlineLoopStart = performance.now();
});
optHoldGlow.addEventListener('change', () => {
  settings.holdGlow = optHoldGlow.checked;
  saveSettings();
  applyUnderline();
  underlineLoopStart = performance.now();
});
settingsEl.querySelectorAll<HTMLButtonElement>('[data-offset]').forEach((b) =>
  b.addEventListener('click', () => {
    settings.offsetMs += Number(b.dataset.offset);
    saveSettings();
    applySettingsUi();
  }),
);
settingsEl.querySelectorAll<HTMLButtonElement>('[data-font]').forEach((b) =>
  b.addEventListener('click', () => {
    const next = Math.round((settings.fontScale + Number(b.dataset.font)) * 10) / 10;
    settings.fontScale = Math.min(2, Math.max(0.6, next));
    saveSettings();
    applySettingsUi();
  }),
);
optKoRoman.addEventListener('change', () => {
  settings.koreanRomanizer = optKoRoman.value as KoreanRomanizer;
  saveSettings();
  setKoreanRomanizer(settings.koreanRomanizer);
  romanCache.clear();
  if (track) void loadLyrics(track);
});
const fontLabel = (f: LyricsFont) =>
  ({ system: t('fontSystem'), serif: t('fontSerif'), mono: t('fontMono') })[f as string] ??
  ({ atkinson: 'Atkinson Hyperlegible', plex: 'IBM Plex Sans', 'open-sans': 'Open Sans' })[f as string] ??
  f;

/** One option per font, each drawn in its own font with the I/l sample. */
const renderFontList = () => {
  fontList.replaceChildren();
  for (const f of Object.keys(LYRICS_FONTS) as LyricsFont[]) {
    const btn = document.createElement('button');
    btn.className = 'font-option' + (f === settings.lyricsFont ? ' selected' : '');
    btn.style.fontFamily = LYRICS_FONTS[f];
    const name = Object.assign(document.createElement('div'), { className: 'name', textContent: fontLabel(f) });
    const sample = Object.assign(document.createElement('div'), { className: 'sample', textContent: FONT_SAMPLE });
    btn.append(name, sample);
    btn.addEventListener('click', () => {
      settings.lyricsFont = f;
      saveSettings();
      applySettingsUi();
      fontPickerEl.hidden = true;
    });
    fontList.append(btn);
  }
};
$('font-btn').addEventListener('click', () => {
  renderFontList();
  fontPickerEl.hidden = false;
});
$('font-close').addEventListener('click', () => (fontPickerEl.hidden = true));
fontPickerEl.addEventListener('click', (e) => {
  if (e.target === fontPickerEl) fontPickerEl.hidden = true;
});
optLang.addEventListener('change', () => {
  settings.lang = optLang.value as LangSetting;
  saveSettings();
  setLang(resolveLang(settings.lang));
  applySettingsUi();
  // Re-render whatever message is showing in the new language.
  if (track) void loadLyrics(track);
  else {
    titleEl.textContent = t('nothingPlaying');
    showMessage(t('playSomething'));
  }
});
settingsEl.querySelectorAll<HTMLButtonElement>('[data-roman]').forEach((b) =>
  b.addEventListener('click', () => {
    // Sizes whichever line is secondary; each mode keeps its own value.
    const key = settings.romanAsMain ? 'originalScale' : 'romanScale';
    const next = Math.round((settings[key] + Number(b.dataset.roman)) * 10) / 10;
    settings[key] = Math.min(1.5, Math.max(0.4, next));
    saveSettings();
    applySettingsUi();
  }),
);
optRomanMain.addEventListener('change', () => {
  settings.romanAsMain = optRomanMain.checked;
  saveSettings();
  applySettingsUi();
});
$('credits-btn').addEventListener('click', () => (creditsEl.hidden = false));
$('credits-close').addEventListener('click', () => (creditsEl.hidden = true));
creditsEl.addEventListener('click', (e) => {
  if (e.target === creditsEl) creditsEl.hidden = true;
});
$('grant').addEventListener('click', () => window.AndroidBridge?.openPermissionSettings());

// Manual scrolling pauses auto-follow for a few seconds. Only a drag or wheel
// counts: a tap (e.g. on a line to seek to it) must not pause following.
for (const ev of ['touchmove', 'wheel'] as const) {
  lyricsEl.addEventListener(
    ev,
    () => {
      userScrollUntil = performance.now() + 4000;
      scrollTarget = -1; // re-center once the grace period ends
    },
    { passive: true },
  );
}

setLang(resolveLang(settings.lang));
setKoreanRomanizer(settings.koreanRomanizer);
applySettingsUi();
// The title is set from code (not data-i18n) so a language switch never overwrites a song title.
titleEl.textContent = t('nothingPlaying');
showMessage(t('playSomething'));
requestAnimationFrame(tick);

if (window.AndroidBridge) {
  window.AndroidBridge.ready();
} else {
  // Browser preview: index.html?title=…&artist=…&duration=<seconds>&t=<seconds>
  const q = new URLSearchParams(location.search);
  if (q.get('title')) {
    const set = (p: Partial<Playback>) => window.__native.onPlayback({ ...playback, ...p, positionMs: p.positionMs ?? positionMs() });
    window.AndroidBridge = {
      ready() {},
      openPermissionSettings() {},
      seekTo: (ms) => set({ positionMs: ms }),
      play: () => set({ playing: true, speed: 1 }),
      pause: () => set({ playing: false, speed: 0 }),
      skipNext() {},
      skipPrevious() {},
      share(text) {
        console.log(text);
        (window as unknown as { __lastShare: string }).__lastShare = text;
        toast('Copied to console');
      },
    };
    window.__native.onTrack({
      title: q.get('title')!,
      artist: q.get('artist') ?? '',
      album: q.get('album'),
      durationMs: Number(q.get('duration') ?? 0) * 1000,
      packageName: 'browser',
    });
    set({ positionMs: Number(q.get('t') ?? 0) * 1000, speed: 1, playing: true });
  }
}

// ---------- update check ----------

{
  const current = window.AndroidBridge?.appVersion?.();
  if (current) {
    void checkForUpdate(current).then((update) => {
      if (!update) return;
      document.querySelectorAll<HTMLElement>('.update-dot').forEach((d) => (d.hidden = false));
      const btn = $('update-btn');
      $('update-version').textContent = t('updateVersion', { v: update.version });
      btn.hidden = false;
      // A navigation away from the app's origin opens in the browser (see MainActivity).
      btn.addEventListener('click', () => (location.href = update.url));
      const text = t('newVersion');
      if (window.AndroidBridge?.toast) window.AndroidBridge.toast(text);
      else toast(text);
    });
  }
}
