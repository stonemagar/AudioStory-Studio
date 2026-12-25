# AudioStory Studio V2.0

[Try the free public app](https://audiostory-studio.stonemagar63.chatgpt.site)

Free personal and educational multilingual audio creation. Runs neural Piper VITS speech synthesis in a browser worker using ONNX Runtime Web and the Piper phonemizer. It does not require a paid shared API key, a Python server, or a login. First use downloads external voice model weights (roughly 63–77 MB per model) which the browser may cache; the browser runtime assets are restored during the build. Text, recordings and background audio are processed locally. Recent Chromium browsers are recommended. Device performance, download availability and pronunciation vary.

## Features

18 Nepali speakers sharing a model, male/female English models and two Hindi voices (the latter for non-commercial use), single/dialogue/alternating narration, script import, chapter splitting, previews, speed and pitch, volume normalization, authorized background audio mixing, WAV/MP3 and chapter ZIP export, and private browser-based recording library.

## Run locally

Install Node.js (20 or newer) and run:

```bash
git clone https://github.com/stonemagar/AudioStory-Studio.git
cd AudioStory-Studio
npm ci
npm run dev
```

Open http://127.0.0.1:4173 in a recent Chromium browser. `npm run build` restores the exact runtime assets from the pinned dependency lockfile into `dist/`. The application itself is buildless HTML, CSS and JavaScript. For another static hosting provider, build and publish `dist/` (serve `.wasm` as `application/wasm`). The model weights download independently on first use. No API key is required.

## Model credits

- Nepali Piper Google model, OpenSLR 43 (Google LLC, CC BY-SA 4.0).
- Hindi Pratham and Priyamvada models, AI4Bharat Indic corpus (CC BY-NC-SA 4.0).
- English Ryan and Lessac model cards in https://huggingface.co/rhasspy/piper-voices.
- Voice models are accessed at pinned revisions of the Piper voices repository, not redistributed with the app.
- eSpeak NG / Piper phonemization (https://github.com/diffusion-studio/piper-wasm; build instructions and corresponding source), ONNX Runtime Web (MIT; https://github.com/microsoft/onnxruntime), @breezystack/lamejs (LGPL-3.0; https://github.com/shijinyu/lamejs) and fflate (MIT; https://github.com/101arrowz/fflate).

The static web files in dist/ are the deployable app. The first local Windows version remains distinct; the public edition uses local browser inference rather than the unofficial Microsoft Edge TTS service.

## Licensing

The hosted tool is free to use. Third-party software and model assets retain their own licences and conditions; Hindi voices are non-commercial. No blanket open-source licence is asserted for the original application code. The ES-module phonemizer adapter in `dist/assets/phonemize.mjs` is derived from the pinned Piper WASM package; the original package and corresponding upstream source are linked above.
