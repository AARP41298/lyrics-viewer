// UI strings. Only English and Mexican Spanish for now; any "es-*" device
// language falls back to es-MX, everything else to English.

const en = {
  // header / static
  nothingPlaying: 'Nothing playing',
  chooseLyrics: 'Choose lyrics',
  menu: 'More options',
  back: 'Back',
  savedLyrics: 'Saved lyrics',
  unsyncedLyrics: 'Unsynced lyrics',
  filterSaved: 'Filter by title or artist',
  savedCount: '{n} saved song(s)',
  noSavedSongs: 'No saved lyrics yet. Play a song to save its lyrics.',
  noLyricsChosen: 'No lyrics chosen for this song.',
  exportLibrary: 'Export library',
  importLibrary: 'Import library',
  exportEmpty: 'No saved lyrics to export yet',
  exportDone: 'Exported {n} song(s)',
  exportFailed: 'Could not save the backup',
  importDone: 'Imported {added} new song(s), updated {updated}',
  importNothing: 'Everything in that backup is already saved',
  importInvalid: 'That file is not a Lyrics Viewer backup',
  importFailed: 'Could not read the backup',
  settings: 'Settings',
  share: 'Share lyrics',
  close: 'Close',
  previous: 'Previous',
  playPause: 'Play / pause',
  next: 'Next',
  // settings
  romanization: 'Romanization',
  romanSize: 'Romanized size',
  smallerRoman: 'Smaller romanization',
  largerRoman: 'Larger romanization',
  showInexact: 'Show lyrics even if inexact',
  countdownDots: 'Countdown dots before each line',
  underlineStyle: 'Underscore style',
  underlineNone: 'None',
  underlineStatic: 'Static',
  underlineAnimated: 'Animated (to the center)',
  underlineSweep: 'Animated (to the right)',
  underlineNext: 'Always show underscore for next lines',
  holdGlow: 'Highlight short words with long times',
  textSize: 'Main font size',
  romanMain: 'Romanized lyrics as main lyrics',
  originalSize: 'Original size',
  smallerText: 'Smaller text',
  largerText: 'Larger text',
  offset: 'Offset',
  language: 'Language',
  groupDisplay: 'Display',
  groupSync: 'Sync',
  lyricsFont: 'Lyrics font',
  fontSystem: 'System (Roboto)',
  fontSerif: 'Serif',
  fontMono: 'Monospace',
  koreanRomanizer: 'Korean romanization',
  koLaotouzi: 'laotouzi (as sung)',
  koEsHangul: 'es-hangul (Revised)',
  languageAuto: 'Device language',
  credits: 'Credits',
  newVersion: 'New version available',
  downloadUpdate: 'Download update',
  updateVersion: 'Version {v} is available',
  // picker
  searchPlaceholder: 'Search LRCLib',
  titlePlaceholder: 'Song title',
  artistPlaceholder: 'Artist',
  search: 'Search',
  // permission
  permissionTitle: 'To follow what YouTube Music or Spotify is playing, allow notification access for Lyrics Viewer.',
  permissionDetail:
    'It is only used to read the media session (title, artist and position) and send play/pause/skip. No notifications are read or stored.',
  openSettings: 'Open settings',
  // credits
  creditsIntro: 'Thank you to the projects that made this app possible:',
  creditsPear:
    'The LRCLib provider, the LRC and lyricsfile parsers, language detection and every romanization in this app come from its synced-lyrics plugin. MIT License, © th-ch and contributors.',
  creditsLaotouzi:
    'Korean romanization (McCune-Reischauer with sound changes), a cleaned-up rewrite of the laotouzi.de converter.',
  creditsLrcget: 'The official LRCLIB client, and home of the lyricsfile format with word-level timing that this app reads.',
  creditsLrclib: 'The free, open lyrics database every lyric here comes from. Thanks to everyone who contributes lyrics to it.',
  creditsLibs:
    'Also built with kuromoji, kuroshiro, es-hangul, hanja, pinyin-pro, chinese-conv, Sanscript, romanize-thai and MediaPipe, with the Atkinson Hyperlegible, IBM Plex Sans and Open Sans fonts (SIL Open Font License).',
  // messages
  playSomething: 'Play something in YouTube Music or Spotify',
  searching: 'Searching LRCLib…',
  noExactMatch: 'No exact match\n{n} result(s) saved',
  noLyrics: 'No lyrics found on LRCLib',
  searchAgain: 'Search again',
  searchManually: 'Search manually',
  couldNotLoad: 'Could not load lyrics\n{msg}',
  retry: 'Retry',
  errTimeout: 'LRCLib timed out',
  errOffline: 'No connection to LRCLib',
  errHttp: 'LRCLib answered HTTP {status}',
  errOther: 'Error: {msg}',
  loading: 'Loading…',
  noSaved: 'No saved results. Try a search.',
  searchingShort: 'Searching…',
  resultsSaved: '{n} result(s) for “{q}”, all saved',
  sortBy: 'Sort results',
  sortBest: 'Sort: best match',
  sortDuration: 'Sort: duration',
  sortName: 'Sort: name',
  sortArtist: 'Sort: artist',
  wordFirst: 'Word-synced first',
  // badges
  badgeInstrumental: 'instrumental',
  badgeWord: 'word-synced',
  badgeSynced: 'synced',
  badgePlain: 'plain',
  badgeNone: 'no lyrics',
  useLyrics: 'Use these lyrics',
  usingLyrics: 'Showing these lyrics',
  // share
  shareTitle: 'Share lyrics',
  shareFormat: 'How should the romanization be included?',
  shareOriginalThenRoman: 'Original first, then romanized',
  shareOriginalThenRomanHint: 'All original lyrics, then all the romanized ones',
  shareInterleaved: 'Intercalated',
  shareInterleavedHint: 'Each line followed by its romanization',
  shareOriginalOnly: 'Only original',
  shareOriginalOnlyHint: 'Kanji / hangul / etc. as written',
  shareRomanOnly: 'Only romanized',
  shareRomanOnlyHint: 'Latin letters only',
  preparing: 'Preparing…',
  nothingToShare: 'No lyrics to share yet',
  sharedBy: 'Shared by Lyrics Viewer (Created by AARP Music)',
};

export type I18nKey = keyof typeof en;

const esMX: Record<I18nKey, string> = {
  nothingPlaying: 'No se está reproduciendo nada',
  chooseLyrics: 'Elegir letra',
  menu: 'Más opciones',
  back: 'Atrás',
  savedLyrics: 'Letras guardadas',
  unsyncedLyrics: 'Letra no sincronizada',
  filterSaved: 'Filtrar por título o artista',
  savedCount: '{n} canción(es) guardada(s)',
  noSavedSongs: 'Aún no hay letras guardadas. Reproduce una canción para guardar su letra.',
  noLyricsChosen: 'No hay letra elegida para esta canción.',
  exportLibrary: 'Exportar biblioteca',
  importLibrary: 'Importar biblioteca',
  exportEmpty: 'Aún no hay letras guardadas para exportar',
  exportDone: 'Se exportaron {n} canción(es)',
  exportFailed: 'No se pudo guardar el respaldo',
  importDone: 'Se importaron {added} canción(es) nuevas y se actualizaron {updated}',
  importNothing: 'Todo lo de ese respaldo ya está guardado',
  importInvalid: 'Ese archivo no es un respaldo de Lyrics Viewer',
  importFailed: 'No se pudo leer el respaldo',
  settings: 'Ajustes',
  share: 'Compartir letra',
  close: 'Cerrar',
  previous: 'Anterior',
  playPause: 'Reproducir / pausar',
  next: 'Siguiente',
  romanization: 'Romanización',
  romanSize: 'Tamaño de romanización',
  smallerRoman: 'Romanización más chica',
  largerRoman: 'Romanización más grande',
  showInexact: 'Mostrar letra aunque no coincida exactamente',
  countdownDots: 'Cuenta regresiva (3 puntos)',
  underlineStyle: 'Estilo del subrayado',
  underlineNone: 'Ninguno',
  underlineStatic: 'Estático',
  underlineAnimated: 'Animado (al centro)',
  underlineSweep: 'Animado (a la derecha)',
  underlineNext: 'Mostrar siempre el subrayado de las siguientes líneas',
  holdGlow: 'Resaltar palabras cortas con tiempos largos',
  textSize: 'Tamaño de letra principal',
  romanMain: 'Romanización como letra principal',
  originalSize: 'Tamaño del original',
  smallerText: 'Texto más chico',
  largerText: 'Texto más grande',
  offset: 'Desfase',
  language: 'Idioma',
  groupDisplay: 'Visualización',
  groupSync: 'Sincronización',
  lyricsFont: 'Fuente de la letra',
  fontSystem: 'Del sistema (Roboto)',
  fontSerif: 'Con serifa',
  fontMono: 'Monoespaciada',
  koreanRomanizer: 'Romanización del coreano',
  koLaotouzi: 'laotouzi (no oficial)',
  koEsHangul: 'es-hangul (Verificada)',
  languageAuto: 'Idioma del dispositivo',
  credits: 'Créditos',
  newVersion: 'Nueva versión disponible',
  downloadUpdate: 'Descargar actualización',
  updateVersion: 'La versión {v} está disponible',
  searchPlaceholder: 'Buscar en LRCLib',
  titlePlaceholder: 'Título de la canción',
  artistPlaceholder: 'Artista',
  search: 'Buscar',
  permissionTitle:
    'Para seguir lo que suena en YouTube Music o Spotify, permite el acceso a notificaciones para Lyrics Viewer.',
  permissionDetail:
    'Solo se usa para leer la sesión multimedia (título, artista y posición) y enviar reproducir/pausar/saltar. No se leen ni se guardan notificaciones.',
  openSettings: 'Abrir ajustes',
  creditsIntro: 'Gracias a los proyectos que hicieron posible esta app:',
  creditsPear:
    'El proveedor de LRCLib, los lectores de LRC y lyricsfile, la detección de idioma y todas las romanizaciones de esta app vienen de su plugin synced-lyrics. Licencia MIT, © th-ch y colaboradores.',
  creditsLaotouzi:
    'Romanización del coreano (McCune-Reischauer con cambios fonéticos), una reescritura del convertidor de laotouzi.de.',
  creditsLrcget:
    'El cliente oficial de LRCLIB y origen del formato lyricsfile con tiempos por palabra que esta app lee.',
  creditsLrclib:
    'La base de datos de letras libre y abierta de donde viene cada letra. Gracias a todas las personas que aportan letras.',
  creditsLibs:
    'También usa kuromoji, kuroshiro, es-hangul, hanja, pinyin-pro, chinese-conv, Sanscript, romanize-thai y MediaPipe, con las fuentes Atkinson Hyperlegible, IBM Plex Sans y Open Sans (SIL Open Font License).',
  playSomething: 'Pon algo en YouTube Music o Spotify',
  searching: 'Buscando en LRCLib…',
  noExactMatch: 'Sin coincidencia exacta\n{n} resultado(s) guardado(s)',
  noLyrics: 'No se encontró la letra en LRCLib',
  searchAgain: 'Buscar de nuevo',
  searchManually: 'Buscar manualmente',
  couldNotLoad: 'No se pudo cargar la letra\n{msg}',
  retry: 'Reintentar',
  errTimeout: 'LRCLib tardó demasiado en responder',
  errOffline: 'Sin conexión con LRCLib',
  errHttp: 'LRCLib respondió HTTP {status}',
  errOther: 'Error: {msg}',
  loading: 'Cargando…',
  noSaved: 'No hay resultados guardados. Intenta una búsqueda.',
  searchingShort: 'Buscando…',
  resultsSaved: '{n} resultado(s) para “{q}”, todos guardados',
  sortBy: 'Ordenar resultados',
  sortBest: 'Orden: mejor coincidencia',
  sortDuration: 'Orden: duración',
  sortName: 'Orden: nombre',
  sortArtist: 'Orden: artista',
  wordFirst: 'Por palabra primero',
  badgeInstrumental: 'instrumental',
  badgeWord: 'sincronizada por palabra',
  badgeSynced: 'sincronizada',
  badgePlain: 'sin sincronizar',
  badgeNone: 'sin letra',
  useLyrics: 'Usar esta letra',
  usingLyrics: 'Ya se muestra esta letra',
  shareTitle: 'Compartir letra',
  shareFormat: '¿Cómo quieres incluir la romanización?',
  shareOriginalThenRoman: 'Primero original, luego romanizada',
  shareOriginalThenRomanHint: 'Toda la letra original y después toda la romanizada',
  shareInterleaved: 'Intercalada',
  shareInterleavedHint: 'Cada línea seguida de su romanización',
  shareOriginalOnly: 'Solo original',
  shareOriginalOnlyHint: 'Kanji / hangul / etc. tal como se escribe',
  shareRomanOnly: 'Solo romanizada',
  shareRomanOnlyHint: 'Solo letras latinas',
  preparing: 'Preparando…',
  nothingToShare: 'Todavía no hay letra para compartir',
  sharedBy: 'Compartido por Lyrics Viewer (Creado por AARP Music)',
};

export type Lang = 'en' | 'es-MX';
export type LangSetting = Lang | 'auto';

const dicts: Record<Lang, Record<I18nKey, string>> = { en, 'es-MX': esMX };

export const resolveLang = (setting: LangSetting): Lang => {
  if (setting !== 'auto') return setting;
  const langs = navigator.languages?.length ? navigator.languages : [navigator.language];
  // The first device language we support wins.
  const first = langs.map((l) => l?.toLowerCase() ?? '').find((l) => l.startsWith('es') || l.startsWith('en'));
  return first?.startsWith('es') ? 'es-MX' : 'en';
};

let current: Lang = 'en';

export const setLang = (lang: Lang) => {
  current = lang;
  document.documentElement.lang = lang;
  applyI18n();
};

export const t = (key: I18nKey, vars: Record<string, string | number> = {}) =>
  dicts[current][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));

/**
 * Static markup: data-i18n -> textContent, data-i18n-aria -> aria-label,
 * data-i18n-placeholder -> placeholder.
 */
export function applyI18n(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n as I18nKey);
  });
  root.querySelectorAll<HTMLElement>('[data-i18n-aria]').forEach((el) => {
    el.setAttribute('aria-label', t(el.dataset.i18nAria as I18nKey));
  });
  root.querySelectorAll<HTMLInputElement>('[data-i18n-placeholder]').forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder as I18nKey);
  });
}
