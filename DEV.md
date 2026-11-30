# Lyrics Viewer — developer notes

Synced lyrics for whatever YouTube Music is playing on your phone, using the
LRCLib provider and the romanizations from the youtube-music desktop app's
`synced-lyrics` plugin. YouTube Music itself is not modified.

## How it works

```
YouTube Music ──MediaSession──▶ MediaWatcher (Kotlin) ──evaluateJavascript──▶ WebView (TS)
                                 title, artist, album,                         LRCLib search
                                 duration, position/speed                      LRC / lyricsfile parse
                                                    ◀── AndroidBridge.seekTo ── romanize (ja/ko/zh/th/hi/bn)
```

- **`LyricsNotificationListener`**: an empty `NotificationListenerService`. Enabling it
  under *Notification access* is what lets the app call
  `MediaSessionManager.getActiveSessions()`. No notifications are read.
- **`MediaWatcher`**: picks the YouTube Music session (or whatever app is playing), listens
  for metadata/playback changes, and sends JSON to the page. Position comes from
  `PlaybackState` (position at `lastPositionUpdateTime` × speed). The page then
  extrapolates it every frame, so nothing is polled.
- **`web/`**: Vite + TypeScript, served from `https://appassets.androidplatform.net` through
  `WebViewAssetLoader`.
  - `src/lyrics/parsers/*` and `language-detector.ts`: copied unchanged from the desktop plugin.
  - `lrclib.ts` and `romanize.ts`: ports of `providers/LRCLib.ts` and `renderer/utils.tsx`.
    Korean uses the [laotouzi romanizer](https://github.com/AARP41298/laotouzi2) by default
    (McCune-Reischauer, as sung), with Pear's es-hangul (Revised Romanization) selectable in ⚙.
    It's a git dependency pinned to a commit; bump the hash in `web/package.json` to update it.

### Using it

- **Synced view:** tap a line to seek. Seek bar plus previous / play-pause / next at the bottom.
- **Saved results (offline):** every LRCLib result for a song is stored in IndexedDB the first
  time it plays. After that the song never hits the network, so downloaded songs played
  offline still get lyrics.
- **Choose lyrics (list icon):** shows all saved results (synced / word-synced / plain,
  duration difference), with a free-text LRCLib search. Search results are saved too. A
  hand-picked result sticks.
- **Errors:** if LRCLib is unreachable, a Retry button appears.
- **Share:** the share button sends the lyrics to WhatsApp or any app through Android's share
  sheet. If the lyrics need romanization, it first asks for a format: original then romanized,
  intercalated, only original, or only romanized. The text ends with
  "Shared by Lyrics Viewer (Created by AARP Music)".
- **⚙ menu:** romanization, romanized lyrics as main lyrics (on by default), inexact matching, main font size,
  romanized (or original) size, timing offset, Korean romanization engine,
  language (device / English / Español (México)), credits.

## Build

Requirements: Node 20+, the Android SDK (platform 36), and JDK 17+. Android Studio's
bundled JBR works.

```sh
cd web && npm install && npm run build   # outputs to app/src/main/assets/web
cd .. && ./gradlew assembleDebug         # app/build/outputs/apk/debug/app-debug.apk
```

On Windows without `JAVA_HOME` set to JDK 17+:
`$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"`.

Install with `adb install -r app/build/outputs/apk/debug/app-debug.apk`. On first launch,
tap **Open settings** and enable notification access for Lyrics Viewer.

The debug build is a separate app, **Lyrics Viewer Dev** (`dev.lyricsviewer.dev`), so it
installs next to a release install without replacing it or its saved library.

### Install the dev build on a phone over Wi-Fi

Turn on **Developer options → Wireless debugging** on the phone (same Wi-Fi as the PC), then:

```powershell
.\scripts\install-dev.ps1 -Pair   # first time: asks for the pairing address and code
.\scripts\install-dev.ps1         # afterwards: finds the phone, builds, installs, opens
```

`-Device ip:port` connects to a specific address; `-SkipBuild` reinstalls the last build.

### Browser preview

`cd web && npm run dev`, then open
`http://localhost:5173/?title=夜に駆ける&artist=YOASOBI&duration=261&t=30`
to fake a playing track.

## Notes

- Romanization runs fully offline. The kuromoji dictionary and the MediaPipe WASM are
  bundled by `web/scripts/copy-assets.mjs`; that's most of the ~26 MB APK. The dictionary
  ships as `*.dat.gzip` because the Android build silently gunzips `*.gz` assets.
  `MainActivity` and the Vite dev server map kuromoji's `*.dat.gz` requests to those files.
- Only new songs (or a manual search) need internet.
- UI strings live in `web/src/i18n.ts` (English and es-MX). Any Spanish device locale uses es-MX;
  everything else uses English.
- The media session doesn't expose YouTube's video ID or the original-language title, so
  matching uses only title + artist + duration.

## Credits

- [Pear Desktop](https://github.com/pear-devs/pear-desktop) (MIT, © th-ch and contributors):
  the LRCLib provider, parsers, language detection and romanization are ported from its
  synced-lyrics plugin.
- [laotouzi Hangul romanizer](https://github.com/AARP41298/laotouzi2): Korean romanization.
- [LRCGET](https://github.com/tranxuanthang/lrcget): the official LRCLIB client, and home of
  the lyricsfile format.
- [LRCLIB](https://lrclib.net): the lyrics database.
