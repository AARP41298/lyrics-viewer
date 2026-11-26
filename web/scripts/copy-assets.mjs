// Copies runtime data that the desktop app loads from jsDelivr into public/,
// so romanization works offline and inside the WebView (see README).
import { cpSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const pub = join(root, 'public');

// Saved as .dat.gzip: the Android build gunzips any *.gz asset and drops the
// extension. kuromoji still asks for *.dat.gz; MainActivity (and the Vite dev
// server, see vite.config.ts) map that to *.dat.gzip.
const dictOut = join(pub, 'kuromoji-dict');
rmSync(dictOut, { recursive: true, force: true });
mkdirSync(dictOut, { recursive: true });
for (const f of readdirSync(join(nm, 'kuromoji/dict'))) {
  if (f.endsWith('.dat.gz')) cpSync(join(nm, 'kuromoji/dict', f), join(dictOut, `${f}ip`));
}

mkdirSync(join(pub, 'mediapipe-wasm'), { recursive: true });
for (const f of ['text_wasm_internal.js', 'text_wasm_internal.wasm']) {
  cpSync(join(nm, '@mediapipe/tasks-text/wasm', f), join(pub, 'mediapipe-wasm', f));
}
console.log('copied kuromoji dict + mediapipe wasm into public/');
