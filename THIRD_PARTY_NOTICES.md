# Third-party notices

16tools includes code from the projects below. Each notice is reproduced as its licence requires.

## OpenJellyKit

Engines, tool logic and tests under `src/engines/` and `src/tools/` marked `Ported from OpenJellyKit` come from https://github.com/OpenJellyKit/openjellykit.

```text
MIT License

Copyright (c) 2026 Open Jellykit contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## SheetJS Community Edition (`vendor/xlsx-0.20.3.tgz`)

Apache-2.0, © SheetJS LLC. Vendored as the tarball SheetJS publishes on its own CDN (the npm `xlsx` package stops at 0.18.5), exactly as OpenJellyKit vendors it. The licence text ships inside the tarball (`package/LICENSE`).

## On-device background removal (`image/remove-background`)

- **@huggingface/transformers 4.3.2** — Apache-2.0, © Hugging Face, Inc. Loaded lazily inside a Web Worker when a background removal starts. Its licence is in the installed package at `node_modules/@huggingface/transformers/LICENSE`.
- **onnxruntime-web 1.31.0-dev.20260914-8d85527a0** — MIT, © Microsoft Corporation. The ONNX Runtime Web backend bundled with Transformers.js. Its SIMD WebAssembly runtime and factory module are fetched at run time from the pinned jsDelivr package URL and cached by the browser.
- **BiRefNet model weights** — MIT. The site fetches `studioludens/birefnet-lite-512` (revision `4a3c40c36c94093cc1e724d9ea428b8fa4b57dc7`) and `naddy24/birefnet-512-webgpu` (revision `ca02a86c094927479e2be583abe87f8ea73fcfda`) directly from Hugging Face when the visitor starts a removal; no weights are bundled in the site.

## On-device speech to text (`media/speech-to-text`)

- **@huggingface/transformers 4.3.2** — Apache-2.0, © Hugging Face, Inc. Loaded lazily inside a Web Worker when transcription starts, sharing the ONNX Runtime and jsDelivr runtime files above.
- **OpenAI Whisper model weights** — Apache-2.0 (Whisper code MIT). The site fetches the ONNX-community q8 exports `onnx-community/whisper-tiny.en` (revision `794207fec2761281fe63a23a94b7e9f53a4efbc1`) and `onnx-community/whisper-base` (revision `27a07b4b52b3a4c5886134bb4320e93e1a4bbc7c`) directly from Hugging Face when the visitor starts a transcription; no weights are bundled in the site.

## Vendored engine payloads (`public/vendor/`)

These packages are copied unchanged from npm by `scripts/copy-vendor.mjs` and served from our own origin. Each package's own licence file is placed beside the payload (as `LICENSE.txt`), with a `SOURCE.txt` naming the package and version; `vendor-manifest.json` records every file's size and SHA-256.

- **pdfjs-dist 6.5.438** — Apache-2.0, © Mozilla and individual contributors. The PDF parser worker, character maps, standard fonts, wasm image decoders and ICC profiles are copied to `/vendor/pdfjs/`. The package `LICENSE` and the licence files of its bundled third-party components (Liberation fonts, Foxit/PDFium, Adobe cmaps, OpenJPEG, JBIG2, qcms, QuickJS) ship under `cmaps/`, `standard_fonts/`, `wasm/` and `iccs/` and travel with those files.
- **@neslinesli93/qpdf-wasm 0.3.1** — the qpdf program compiled to WebAssembly (`qpdf.wasm`, qpdf 12.2.0) is **Apache-2.0** (QPDF contributors); the package's JavaScript glue and build files are ISC, © 2026 Tommaso Pifferi. Served as separate unmodified files `/vendor/qpdf/qpdf.js` and `/vendor/qpdf/qpdf.wasm`; the package's ISC `LICENSE` is copied to `/vendor/qpdf/LICENSE.txt`.
- **wasm-media-encoders 0.7.0** — the package's build files and encoder interface are MIT, © 2020–2024 arseneyr; `mp3.wasm` is the LAME MP3 encoder 3.100, under **LGPL-2.0-or-later**. It is served as one separate unmodified file, `/vendor/mp3/mp3.wasm`, loaded by URL in a worker and never bundled into our chunks; the package MIT `LICENSE` is copied to `/vendor/mp3/LICENSE.txt`.
- **libheif-js 1.23.5** — **LGPL-3.0-or-later**; the package `LICENSE` is the GNU LGPL version 3 text and covers libheif and the libde265 HEVC decoder compiled into `libheif.wasm` (decoding only; no HEVC encoder is compiled in). Served as separate unmodified files `/vendor/heif/libheif.js` and `/vendor/heif/libheif.wasm`, loaded by URL; the LGPL `LICENSE` is copied to `/vendor/heif/LICENSE.txt`.
- **tesseract.js 7.0.0** — Apache-2.0. The worker script is copied to `/vendor/tesseract/worker.min.js`; `LICENSE.md` is copied to `/vendor/tesseract/LICENSE.txt`.
- **tesseract.js-core 7.0.0** — Apache-2.0. The recognition cores are copied to `/vendor/tesseract/core/`; `LICENSE` is copied to `/vendor/tesseract/core/LICENSE.txt`.
- **@tesseract.js-data/eng 1.0.0** — the npm package declares MIT and ships no licence file. It contains English trained data for Tesseract; the Tesseract tessdata project publishes its trained data under Apache-2.0. Copied to `/vendor/tesseract/lang/eng.traineddata.gz` with a `SOURCE.txt`.
