import { copyFile, mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('..', import.meta.url));
const assets = resolve(root, 'dist/assets');
await mkdir(assets, { recursive: true });
const copies = {
  'ort.wasm.min.mjs': 'onnxruntime-web/dist/ort.wasm.min.mjs',
  'ort-wasm-simd-threaded.mjs': 'onnxruntime-web/dist/ort-wasm-simd-threaded.mjs',
  'ort-wasm-simd-threaded.wasm': 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
  'piper_phonemize.data': '@diffusionstudio/piper-wasm/build/piper_phonemize.data',
  'piper_phonemize.wasm': '@diffusionstudio/piper-wasm/build/piper_phonemize.wasm',
  'lamejs.mjs': '@breezystack/lamejs/dist/lamejs.js',
  'fflate.mjs': 'fflate/esm/browser.js',
};
for (const [name, source] of Object.entries(copies)) {
  await copyFile(resolve(root, 'node_modules', source), resolve(assets, name));
}
console.log('Browser speech-engine assets are ready.');
