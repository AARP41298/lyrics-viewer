import { LanguageDetector } from '@mediapipe/tasks-text';
import * as lazyVar from 'lazy-var';

import modelAssetPath from './language_detector.tflite?url';

// Bundled (scripts/copy-assets.mjs) instead of jsDelivr: works offline and in the WebView.
const wasmFileset = {
  wasmLoaderPath: new URL('mediapipe-wasm/text_wasm_internal.js', location.href).href,
  wasmBinaryPath: new URL('mediapipe-wasm/text_wasm_internal.wasm', location.href).href,
};

const languageDetector = lazyVar.lazy(async () => {
  return LanguageDetector.createFromOptions(wasmFileset, {
    baseOptions: {
      modelAssetPath,
    },
    maxResults: 1,
  });
});

export async function detectLanguage(
  text: string,
): Promise<string | undefined> {
  const trimmed = text.trim();
  if (!trimmed) return undefined;

  try {
    const detector = await languageDetector.get();
    const result = detector.detect(trimmed);
    const top = result.languages[0];
    if (!top) return undefined;

    return top.languageCode.split('-')[0];
  } catch {
    return undefined;
  }
}
