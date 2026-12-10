# Lyrics Viewer

[Español](README.md) · **English**

**Synced lyrics for the song playing on YouTube Music**, on your Android phone.

Play a song in YouTube Music, open Lyrics Viewer, and the lyrics scroll along with the music.
Korean, Japanese, Chinese and other scripts are shown with a romanized line on top, so you can sing along.

It also works with Spotify and other music players that show media controls in the notification shade.

**[Download the latest version](https://github.com/AARP41298/ytm-lyrics-android/releases/latest)** (the `.apk` file)

<p>
  <img src="docs/screenshots/word-synced.png" width="260" alt="Word-synced lyrics with the current word underlined">
  <img src="docs/screenshots/korean.png" width="260" alt="Korean song with romanization">
  <img src="docs/screenshots/japanese.png" width="260" alt="Japanese song with romanization">
</p>

## Features

### Lyrics that follow the song

- The current line lights up and the view scrolls with it. Tap any line to jump there.
- With **word-synced** lyrics, each word lights up as it's sung, and the word being sung is underlined.
- **Countdown dots** under each line count down to the next line. After an instrumental break,
  you get one dot per second (up to 20), so you always know when the singing starts again.
- Play, pause, skip and seek from the bottom bar, without switching back to YouTube Music.
- Lines sung at the same time (duets, echoes) sit together in a box and light up together. A line entirely in parentheses (an echo or backing vocal) lights up without moving the view.

### Romanization for Korean, Japanese and more

Lyrics in Korean, Japanese, Chinese, Thai, Hindi and Bengali get a romanized line
(the sounds written in Latin letters), with the original script under it.
You can swap which one is bigger, or turn romanization off.

### Pick the lyrics you want

<p>
  <img src="docs/screenshots/picker.png" width="260" alt="Choose lyrics list">
  <img src="docs/screenshots/preview.png" width="260" alt="Preview before choosing">
</p>

If the lyrics are wrong or missing, open **Choose lyrics**. You'll see every version found for the song:
whether it's synced, how much its length differs from the song, and the first few lines.
Tap one to preview it in full before using it, or search by title and artist yourself.
Your choice is remembered.

### Works offline

<p>
  <img src="docs/screenshots/library.png" width="260" alt="Saved lyrics">
  <img src="docs/screenshots/menu.png" width="260" alt="Menu">
</p>

- Lyrics are saved the first time a song plays, so downloaded songs still get lyrics without internet.
- **Saved lyrics** lists every saved song. Open one to read it, or share it.
- **Export / Import** saves your whole library to a file, so you can move it to a new phone.

### Share

Send the lyrics to WhatsApp or any other app. For songs with romanization, choose the format:
original, romanized, or both.

### Settings

<img src="docs/screenshots/settings.png" width="260" align="right" alt="Settings">

- Romanization on or off, and which line goes on top
- Font and text size
- Countdown dots on or off
- Underline style for the word being sung: none, static, shrinking to the center, or shrinking to the right (its length shows how long the word lasts), each with an animated preview
- With an animated style: always show the underline for the next lines, and highlight short words held for a long time with a glow (they glow before they're sung)
- Timing offset, in case the lyrics run early or late
- Korean romanization style
- App language: English or Spanish
- When a new version is out, a yellow dot shows on the menu and **Download update** takes you there

<br clear="right">

## Install

1. Download the `.apk` from the [latest release](https://github.com/AARP41298/ytm-lyrics-android/releases/latest) and open it on your phone.
   Android may ask you to allow installing apps from your browser or file manager.
2. Open **Lyrics Viewer** and tap **Open settings**.
3. Turn on **notification access** for Lyrics Viewer. This is how the app knows which song is playing and where it is.
   It doesn't read your notifications.
4. Play something in YouTube Music (or Spotify, or another player).

To update, install the new `.apk` over the old one. Your saved lyrics stay.

## Credits

Lyrics come from [LRCLIB](https://lrclib.net), a free, community-made lyrics database.
Lyrics search and romanization are based on the synced-lyrics plugin of
[Pear Desktop](https://github.com/pear-devs/pear-desktop).
Korean romanization uses [laotouzi](https://github.com/AARP41298/laotouzi2).

Lyrics Viewer isn't affiliated with YouTube or Google, and doesn't modify the YouTube Music app.

---

Building the app or contributing? See [DEV.md](DEV.md).
