# AudioStory Studio V2.1

[Try the free public app](https://audiostory-studio.stonemagar63.chatgpt.site)

Free personal and educational multilingual audio creation. Runs neural Piper VITS speech synthesis in a browser worker using ONNX Runtime Web, the Piper phonemizer and a grapheme-based VITS voice. It does not require a paid shared API key, a Python server, or a login. First use downloads external voice model weights (roughly 63–114 MB per model) which the browser may cache; the browser runtime assets are restored during the build. Text, recordings and background audio are processed locally. Recent Chromium browsers are recommended. Device performance, download availability and pronunciation vary.

## Features

19 Nepali voices (18 female speakers sharing a model and one genuine male voice), male/female English and Hindi voices (Hindi for non-commercial use), language and gender filters, distinct voice display names, single/dialogue/alternating narration, script import, chapter splitting, previews, speed and pitch, volume normalization, authorized background audio mixing, WAV/MP3 and chapter ZIP export, and private browser-based recording library.

## Nepali voice guide

- **Diwas (male):** separate 114 MB Nepali-English VITS model, intended for research and education only; first use downloads the model. English words known to its pronunciation dictionary can be entered in Roman script; write unknown words in Devanagari. For long scripts, shorter clips and a recent Chromium browser are recommended. Voice quality and speed depend on the device.
- **Aasha through Tara (female):** the 18 original Piper voices, sharing one approximately 77 MB model. These display names are fictional aliases, not the actual speakers' names.
- Open Voice library, choose नेपाली and filter by gender. Preview a voice, then assign it as Speaker A or B. The Nepali sample dialogue uses Diwas and Aasha.

## Run locally

### 1. Install prerequisites

Node.js runs the local server and npm installs the JavaScript dependencies. Neither is needed to use the hosted app. The original minimum is Node.js 20; use a currently supported LTS release instead (22 or newer). Download from https://nodejs.org/en/download. Choose the architecture matching your computer. Git is optional if you download the repository ZIP instead (https://git-scm.com/downloads).

**Windows:** Download the LTS MSI installer and follow its prompts, or run in PowerShell:

```powershell
winget install --id OpenJS.NodeJS.LTS -e
```

Close and reopen your terminal and VS Code after installation.

**macOS:** Download the LTS macOS PKG installer, choosing the appropriate architecture if prompted (Apple Silicon or Intel). Alternatively, if Homebrew is already installed and approved, run `brew install node@24` and follow Homebrew's PATH instructions.

**Linux:** Follow the Linux installation instructions on the official Node.js download page for your distribution, or use the standalone binary archive described below. Distribution package repositories may contain outdated Node.js versions.

### 2. Portable setup (only where permitted)

On managed university or workplace devices, ask IT whether portable development tools are allowed. Do not use portable binaries to circumvent organisational restrictions. If permission is denied, use the hosted app or an approved computer.

**Windows:** Download the official LTS Windows ZIP archive (x64 or ARM64), extract it and rename the extracted folder to `nodejs` inside Documents. Ensure `node.exe` and `npm.cmd` are directly inside that folder. In PowerShell:

```powershell
$env:Path = "$HOME\Documents\nodejs;$env:Path"
node -v
npm.cmd -v
```

**macOS and Linux:** Download the official standalone binary archive matching your OS and CPU, extract it into your home directory and rename the extracted folder to `nodejs`. For Linux use the appropriate Linux archive, not the macOS archive. In Terminal:

```bash
export PATH="$HOME/nodejs/bin:$PATH"
node -v
npm -v
```

These PATH changes apply only to the current terminal session; repeat them in a new session. Verify downloaded archives against the official release checksums when possible.

### 3. Verify installation

```bash
node -v
npm -v
git --version
```

Node and npm should print version numbers. Git is only needed for cloning. On Windows PowerShell, use `npm.cmd -v` if script execution is restricted.

### 4. Obtain and run the project

If you have Git:

```bash
git clone https://github.com/stonemagar/AudioStory-Studio.git
cd AudioStory-Studio
npm ci
npm run dev
```

If you already cloned the project, do not clone it again. Alternatively, on GitHub choose **Code > Download ZIP**, extract it, and open a terminal in the extracted project folder containing `package.json` and `package-lock.json`. Run the last two npm commands above.

Open http://127.0.0.1:4173 in a recent Chromium browser. Keep the terminal running while using the app; press Ctrl+C to stop the server.

### 5. Project commands

| Command | Purpose |
| --- | --- |
| `npm ci` | Install dependencies from the lockfile |
| `npm run build` | Restore runtime assets into dist/ |
| `npm run dev` | Build assets and start the local server |
| `npm start` | Start the server only; build assets first |

### 6. Troubleshooting

| Problem | Resolution |
| --- | --- |
| npm or node not recognised | Install Node.js or configure the approved portable PATH; reopen the terminal. |
| Windows installer error 1625 | Organisation policy blocks installation. Contact IT; use portable tools only with permission, or use the hosted app. |
| PowerShell blocks npm.ps1 | Use `npm.cmd ci`, then `npm.cmd run dev`; do not weaken execution policy. |
| npm cannot find package.json | Open the terminal in the extracted or cloned project root. |
| npm ci fails | Confirm a supported LTS Node version and that package-lock.json is present; check the error and network access. Do not delete the lockfile as a first fix. |
| Network, proxy or certificate errors | Use an approved network or ask IT to configure the proxy/certificates. Do not disable TLS verification. |
| Port 4173 already in use | Stop your previous local server with Ctrl+C, or close the application using the port if authorised. |
| Voice fails to load | Check internet access, browser storage and supported Chromium browser; retry the model download. |
| Missing runtime assets | Run `npm ci` and `npm run dev` from the project root. |

### Deployment notes

`npm run build` restores the exact runtime assets from the pinned dependency lockfile into `dist/`. The application itself is buildless HTML, CSS and JavaScript. For another static hosting provider, build and publish `dist/` (serve `.wasm` as `application/wasm`). The model weights download independently on first use. No API key is required.

## Model credits

- Nepali female Piper Google model, OpenSLR 43 (Google LLC, CC BY-SA 4.0).
- Nepali male: [Nepali-English Code-Mixed VITS](https://huggingface.co/diwass/nepali-english-codemixed-vits), by Diwas Shrestha, Aagav Ojha and Aabartan Man Karmacharya, Pulchowk Campus, Tribhuvan University (2026), CC BY-SA 4.0. The model and pronunciation dictionary are downloaded from pinned revision `b99ff45f4ce4ff1e119efcd5e923a572dd509c6a`. The author consented to voice release for research and education; use only for those purposes, never impersonate or pass synthetic speech off as real. The browser frontend adapts the model's documented symbol mapping and normalisation.
- Hindi Pratham and Priyamvada models, AI4Bharat Indic corpus (CC BY-NC-SA 4.0).
- English Ryan and Lessac model cards in https://huggingface.co/rhasspy/piper-voices.
- Voice models are accessed at pinned revisions of the Piper voices repository, not redistributed with the app.
- eSpeak NG / Piper phonemization (https://github.com/diffusion-studio/piper-wasm; build instructions and corresponding source), ONNX Runtime Web (MIT; https://github.com/microsoft/onnxruntime), @breezystack/lamejs (LGPL-3.0; https://github.com/shijinyu/lamejs) and fflate (MIT; https://github.com/101arrowz/fflate).

The static web files in dist/ are the deployable app. The first local Windows version remains distinct; the public edition uses local browser inference rather than the unofficial Microsoft Edge TTS service.

## Licensing

The hosted tool is free to use. Third-party software and model assets retain their own licences and conditions; Hindi voices are non-commercial; Diwas is intended for research and education only. No blanket open-source licence is asserted for the original application code. The ES-module phonemizer adapter in `dist/assets/phonemize.mjs` is derived from the pinned Piper WASM package; the original package and corresponding upstream source are linked above.
