# K2 — Can we port OpenJellyKit's engines and tools, and how much of our benchmark do they cover?

Date: 2026-12-13 · Research sub-agent report · Read-only survey of `C:/Users/patel/Desktop/personal/16tools.site/.internal/reference/openjellykit`.

## Summary

OpenJellyKit (OpenJellyKit/openjellykit, **MIT**, Copyright (c) 2026 Open Jellykit contributors) is a genuine same-problem source: **106 engine folders**, **845 tools**, 77,638 engine LOC excluding tests, and 144 engine test files. It is Next.js/React, not TanStack Start, but the engine layer is plain TypeScript.

- **Coverage: 533 / 551 (96.7%).** 327 benchmark slugs exist verbatim; another 206 have the same primary job under a different slug; **18 have no counterpart** (list in Coverage).
- **Engines: 68 `port`, 35 `port+adapter`, 3 `review`, 0 `skip`.** No `src/engines/` folder is licence-blocked. The copyleft is one layer down: the tools use vendored **LGPL-3.0 LAME** (MP3 output) and **LGPL-3.0 libheif-js** (HEIC decode) as separate files. Our [dependencies rule](../rules/dependencies.md) forbids LGPL in any form, so those tool paths are not portable as-is.
- **Port cost is not the table's dependency column.** 91 of 106 engines import OpenJellyKit's `@/lib` (ToolError, file helpers, worker plumbing); every tool is split into `logic.ts` + `meta.ts` + `strings.ts` + a Next/React `Tool.tsx`. Port `logic/meta/strings` and rewrite the UI in our SDK.
- **Attribution is required, not optional.** MIT asks for the copyright and permission notice in all copies or substantial portions. Keep the notice in each ported file and add a third-party notices file (planned).
- **What it does not solve:** AVIF output still needs WASM (its image engine only uses browser codecs); MP3 output is LGPL; HEIC decode is LGPL; the 18 missing tools in Coverage remain ours to build.

## Engines

Method: one row per folder under `src/engines/`. `files/LOC` counts non-test source files and their lines; `tests` counts `*.test|spec|e2e.*` files. `external deps` comes from import/re-export scan of non-test sources (and is otherwise unused at runtime). `browser APIs` comes from identifier scan; `pure` means no canvas/WebCodecs/WebAudio/DOM/Worker/fetch/WASM identifier. The scan flagged `axios` in `curl-command` from a generated code string, not an import — corrected below. `Blob`/`File` are web globals but need no adapter, so they do not change a `port` verdict. All deps listed are permissive (MIT/BSD/ISC/Apache-2.0); LGPL is not present in `src/engines/`.

Verdicts: `port` = pure TS and permissive deps; `port+adapter` = browser API surface, isolate behind an adapter; `review` = licence or quality doubt; `skip` = do not port.

| engine                 | files/LOC | external deps                                              | browser APIs / purity                                             | tests | our PRD | verdict      |
| ---------------------- | --------- | ---------------------------------------------------------- | ----------------------------------------------------------------- | ----- | ------- | ------------ |
| `text-stats`           | 6/1219    | —                                                          | pure                                                              | 1     | E01     | port         |
| `table-formats`        | 6/1005    | —                                                          | DOM                                                               | 1     | E01     | port+adapter |
| `json-source`          | 1/848     | —                                                          | pure                                                              | 1     | E01     | port         |
| `xml-markup`           | 4/745     | —                                                          | DOM                                                               | 1     | E01     | port+adapter |
| `line-diff`            | 2/734     | `diff`                                                     | pure                                                              | 1     | E01     | port         |
| `csv-profile`          | 2/523     | `papaparse`                                                | pure                                                              | 1     | E01     | port         |
| `csv`                  | 2/513     | `papaparse`                                                | pure                                                              | 1     | E01     | port         |
| `unicode-text-styles`  | 2/500     | —                                                          | pure                                                              | 1     | E01     | port         |
| `html-markdown`        | 4/477     | `turndown`                                                 | DOM                                                               | 1     | E01     | port+adapter |
| `xml-json`             | 2/409     | —                                                          | DOM                                                               | 1     | E01     | port+adapter |
| `json-tree`            | 2/379     | —                                                          | pure                                                              | 1     | E01     | port         |
| `csv-table`            | 2/353     | —                                                          | pure                                                              | 1     | E01     | port         |
| `text-extract`         | 2/281     | —                                                          | pure                                                              | 2     | E01     | port         |
| `prettier-format`      | 2/195     | `prettier`                                                 | pure                                                              | 1     | E01     | port         |
| `markdown`             | 2/186     | `dompurify`, `marked`                                      | pure                                                              | 1     | E01     | port         |
| `csv-grid`             | 2/172     | `papaparse`                                                | pure                                                              | 1     | E01     | port         |
| `csv-key`              | 2/104     | —                                                          | pure                                                              | 1     | E01     | port         |
| `text-case`            | 1/66      | —                                                          | pure                                                              | 1     | E01     | port         |
| `text-lines`           | 1/57      | —                                                          | pure                                                              | 1     | E01     | port         |
| `rational-matrix`      | 4/946     | —                                                          | pure                                                              | 1     | E02     | port         |
| `calendar-date`        | 2/478     | —                                                          | pure                                                              | 2     | E02     | port         |
| `time-zones`           | 2/460     | —                                                          | pure                                                              | 1     | E02     | port         |
| `integer-math`         | 2/312     | —                                                          | pure                                                              | 1     | E02     | port         |
| `decimal-notation`     | 2/303     | —                                                          | pure                                                              | 1     | E02     | port         |
| `descriptive-stats`    | 2/281     | —                                                          | pure                                                              | 1     | E02     | port         |
| `timer-clock`          | 2/252     | —                                                          | WebAudio                                                          | 1     | E02     | port+adapter |
| `time-span`            | 2/240     | —                                                          | pure                                                              | 1     | E02     | port         |
| `compound-growth`      | 2/204     | —                                                          | pure                                                              | 1     | E02     | port         |
| `rational`             | 2/203     | —                                                          | pure                                                              | 1     | E02     | port         |
| `post-length`          | 1/194     | —                                                          | pure                                                              | 1     | E02     | port         |
| `number-words`         | 2/179     | —                                                          | pure                                                              | 1     | E02     | port         |
| `pixel-geometry`       | 2/170     | —                                                          | pure                                                              | 1     | E02     | port         |
| `number-display`       | 1/118     | —                                                          | pure                                                              | 1     | E02     | port         |
| `decimal-numbers`      | 1/115     | —                                                          | pure                                                              | 1     | E02     | port         |
| `check-digits`         | 1/107     | —                                                          | pure                                                              | 1     | E02     | port         |
| `random-draw`          | 1/98      | —                                                          | pure                                                              | 1     | E02     | port         |
| `ad-metrics`           | 2/74      | —                                                          | pure                                                              | 1     | E02     | port         |
| `byte-recipe`          | 6/1900    | `@noble/ciphers`, `@noble/hashes`, `fflate`, `hash-wasm`   | pure                                                              | 2     | E03     | port         |
| `curl-command`         | 8/1475    | — (axios only in generated code strings)                   | pure                                                              | 1     | E03     | port         |
| `x509-fields`          | 9/1073    | `@noble/hashes`, `asn1js`, `pkijs`, `punycode`             | pure                                                              | 1     | E03     | port         |
| `password-encryption`  | 2/472     | —                                                          | Blob/File                                                         | 1     | E03     | port         |
| `ip-address`           | 4/457     | —                                                          | pure                                                              | 1     | E03     | port         |
| `sql-emit`             | 2/380     | —                                                          | pure                                                              | 1     | E03     | port         |
| `http-request`         | 2/318     | —                                                          | pure                                                              | 1     | E03     | port         |
| `qr-matrix`            | 6/222     | `jsqr`, `qrcode`                                           | pure                                                              | 1     | E03     | port         |
| `byte-codec`           | 2/194     | —                                                          | pure                                                              | 1     | E03     | port         |
| `regex-run`            | 2/146     | —                                                          | pure                                                              | 1     | E03     | port         |
| `secure-random`        | 2/105     | —                                                          | pure                                                              | 1     | E03     | port         |
| `base64`               | 2/79      | —                                                          | pure                                                              | 1     | E03     | port         |
| `pixel-effects`        | 12/1788   | —                                                          | Blob/File, canvas, Worker                                         | 1     | E04     | port+adapter |
| `image-canvas`         | 9/1121    | —                                                          | Blob/File, canvas, DOM                                            | 2     | E04     | port+adapter |
| `screenshot-frame`     | 5/947     | —                                                          | canvas                                                            | 1     | E04     | port+adapter |
| `image-metadata`       | 6/932     | `exifr`                                                    | pure                                                              | 1     | E04     | port         |
| `gif-encode`           | 5/848     | `gifenc`                                                   | pure                                                              | 2     | E04     | port         |
| `image-filters`        | 8/790     | —                                                          | canvas                                                            | 1     | E04     | port+adapter |
| `image-tone`           | 7/615     | —                                                          | Blob/File, canvas, Worker                                         | 1     | E04     | port+adapter |
| `ink-strokes`          | 4/593     | —                                                          | pure                                                              | 1     | E04     | port         |
| `gif-decode`           | 3/580     | —                                                          | pure                                                              | 1     | E04     | port         |
| `color-quantize`       | 2/460     | —                                                          | canvas                                                            | 1     | E04     | port+adapter |
| `image-text-layer`     | 4/460     | —                                                          | canvas                                                            | 1     | E04     | port+adapter |
| `image-keying`         | 4/445     | —                                                          | Blob/File, canvas                                                 | 1     | E04     | port+adapter |
| `image-layout`         | 2/291     | —                                                          | pure                                                              | 1     | E04     | port         |
| `image-output`         | 2/170     | —                                                          | Blob/File                                                         | 1     | E04     | port         |
| `image-diff`           | 2/141     | —                                                          | pure                                                              | 1     | E04     | port         |
| `ico-file`             | 2/125     | —                                                          | pure                                                              | 1     | E04     | port         |
| `pptx-slides`          | 12/4503   | `@pdf-lib/fontkit`, `fast-xml-parser`, `fflate`, `pdf-lib` | pure                                                              | 3     | E05     | review       |
| `pdf-compose`          | 12/3148   | `@pdf-lib/fontkit`, `pdf-lib`                              | Blob/File, DOM, fetch/WebSocket                                   | 4     | E05     | port+adapter |
| `pdf-inspect`          | 8/2678    | `pdf-lib`                                                  | DOM                                                               | 2     | E05     | port+adapter |
| `pdf-recompress`       | 13/2536   | `fflate`, `pdf-lib`                                        | Blob/File, canvas, DOM                                            | 3     | E05     | port+adapter |
| `pdf-pages`            | 8/1365    | `pdf-lib`                                                  | DOM                                                               | 3     | E05     | port+adapter |
| `pdf-text-overlay`     | 7/986     | `pdf-lib`                                                  | canvas, DOM                                                       | 2     | E05     | port+adapter |
| `pdf-text`             | 5/872     | —                                                          | pure                                                              | 2     | E05     | port         |
| `business-docs`        | 6/785     | —                                                          | pure                                                              | 1     | E05     | port         |
| `pdf-security`         | 9/761     | `@neslinesli93/qpdf-wasm`                                  | Blob/File, WASM                                                   | 1     | E05     | port+adapter |
| `spreadsheet-workbook` | 2/647     | `xlsx`                                                     | pure                                                              | 1     | E05     | review       |
| `ledger-document`      | 6/598     | `pdf-lib`                                                  | canvas                                                            | 1     | E05     | port+adapter |
| `pdf-form`             | 2/535     | `pdf-lib`                                                  | pure                                                              | 1     | E05     | port         |
| `pdf-stamp`            | 4/478     | `pdf-lib`                                                  | canvas, DOM                                                       | 1     | E05     | port+adapter |
| `pdf-page-raster`      | 6/408     | `pdf-lib`                                                  | canvas, DOM                                                       | 2     | E05     | port+adapter |
| `page-marks`           | 2/299     | —                                                          | canvas                                                            | 1     | E05     | port+adapter |
| `pdf-geometry`         | 2/270     | `pdf-lib`                                                  | DOM                                                               | 1     | E05     | port+adapter |
| `pdf-imposition`       | 2/262     | `pdf-lib`                                                  | DOM                                                               | 1     | E05     | port+adapter |
| `pdf-page-geometry`    | 2/262     | `pdf-lib`                                                  | pure                                                              | 1     | E05     | port         |
| `paper-size`           | 1/136     | —                                                          | pure                                                              | 1     | E05     | port         |
| `css-color`            | 5/599     | `culori`                                                   | pure                                                              | 1     | E06     | port         |
| `tile-pattern`         | 2/328     | —                                                          | pure                                                              | 1     | E06     | port         |
| `svg-document`         | 2/267     | —                                                          | pure                                                              | 1     | E06     | port         |
| `color-vision`         | 1/260     | —                                                          | canvas                                                            | 1     | E06     | port+adapter |
| `css-length`           | 3/234     | —                                                          | pure                                                              | 1     | E06     | port         |
| `css-effects`          | 2/164     | —                                                          | pure                                                              | 1     | E06     | port         |
| `svg-shape`            | 1/86      | —                                                          | pure                                                              | 1     | E06     | port         |
| `email-message`        | 14/1995   | `@kenjiuno/msgreader`, `postal-mime`                       | DOM                                                               | 2     | E07     | review       |
| `folder-entries`       | 1/122     | —                                                          | pure                                                              | 1     | E07     | port         |
| `hex-dump`             | 1/86      | —                                                          | pure                                                              | 1     | E07     | port         |
| `byte-order-mark`      | 1/76      | —                                                          | pure                                                              | 1     | E07     | port         |
| `video-transcode`      | 30/8276   | `mp4-muxer`, `mp4box`, `webm-muxer`                        | Blob/File, canvas, DOM, WebAudio, WebCodecs, Worker               | 9     | E08     | port+adapter |
| `media-container`      | 9/2744    | —                                                          | Blob/File, WebCodecs                                              | 1     | E08     | port+adapter |
| `audio-buffer`         | 14/1985   | —                                                          | Blob/File, DOM, WebAudio, WebCodecs, Worker                       | 5     | E08     | port+adapter |
| `audio-effects`        | 16/1851   | —                                                          | Blob/File, WebCodecs, Worker                                      | 4     | E08     | port+adapter |
| `video-render`         | 12/1810   | —                                                          | Blob/File, canvas, DOM, MediaRecorder/Stream, WebAudio, WebCodecs | 1     | E08     | port+adapter |
| `media-capture`        | 8/1547    | —                                                          | Blob/File, canvas, DOM, MediaRecorder/Stream, WebAudio            | 1     | E08     | port+adapter |
| `audio-analysis`       | 4/762     | —                                                          | pure                                                              | 2     | E08     | port         |
| `tone-synth`           | 8/710     | —                                                          | Blob/File, WebAudio, Worker                                       | 4     | E08     | port+adapter |
| `subtitles`            | 4/698     | —                                                          | pure                                                              | 1     | E08     | port         |
| `video-frames`         | 4/659     | —                                                          | Blob/File, canvas, DOM, WebCodecs                                 | 1     | E08     | port+adapter |
| `audio-filters`        | 3/223     | —                                                          | pure                                                              | 1     | E08     | port         |

## Dependencies

Runtime `dependencies` from `package.json`; licences and unpacked sizes checked with `npm view <pkg> license version dist.unpackedSize --json` on 2026-12-13. Declared ranges are shown, except exact pins (`qpdf-wasm`, `libheif-js`, `wasm-media-encoders`, `@sentry/browser`, `@vercel/analytics`, `xlsx`).

#### Framework / UI

| dependency     | declared version | licence | unpacked size | note                                           |
| -------------- | ---------------- | ------- | ------------- | ---------------------------------------------- |
| `next`         | 16.5.0           | MIT     | 189.3 MiB     | unpacked >25 MiB; served chunk must stay under |
| `react`        | 19.3.1           | MIT     | 0.2 MiB       |                                                |
| `react-dom`    | 19.3.1           | MIT     | 7.7 MiB       |                                                |
| `geist`        | ^1.9.2           | OFL-1.1 | 7.9 MiB       | font licence, not on our allow-list: review    |
| `lucide-react` | ^1.87.0          | ISC     | 35.4 MiB      | unpacked >25 MiB; served chunk must stay under |

#### Editors / formatting

| dependency                    | declared version | licence      | unpacked size | note |
| ----------------------------- | ---------------- | ------------ | ------------- | ---- |
| `codemirror`                  | ^6.0.2           | MIT          | 0.0 MiB       |      |
| `@codemirror/autocomplete`    | ^6.20.4          | MIT          | 0.2 MiB       |      |
| `@codemirror/commands`        | ^6.11.2          | MIT          | 0.2 MiB       |      |
| `@codemirror/lang-css`        | ^6.3.1           | MIT          | 0.0 MiB       |      |
| `@codemirror/lang-html`       | ^6.4.12          | MIT          | 0.1 MiB       |      |
| `@codemirror/lang-javascript` | ^6.2.5           | MIT          | 0.1 MiB       |      |
| `@codemirror/lang-json`       | ^6.0.2           | MIT          | 0.0 MiB       |      |
| `@codemirror/lang-markdown`   | ^6.5.3           | MIT          | 0.1 MiB       |      |
| `@codemirror/lang-sql`        | ^6.10.0          | MIT          | 0.1 MiB       |      |
| `@codemirror/lang-xml`        | ^6.1.0           | MIT          | 0.0 MiB       |      |
| `@codemirror/lang-yaml`       | ^6.1.3           | MIT          | 0.0 MiB       |      |
| `@codemirror/language`        | ^6.13.1          | MIT          | 0.3 MiB       |      |
| `@codemirror/lint`            | ^6.9.8           | MIT          | 0.1 MiB       |      |
| `@codemirror/search`          | ^6.7.3           | MIT          | 0.1 MiB       |      |
| `@codemirror/state`           | ^6.7.6           | MIT          | 0.4 MiB       |      |
| `@codemirror/view`            | ^6.44.2          | MIT          | 1.2 MiB       |      |
| `prettier`                    | ^3.10.2          | MIT          | 11.0 MiB      |      |
| `terser`                      | ^5.51.4          | BSD-2-Clause | 2.2 MiB       |      |
| `csso`                        | ^5.0.5           | MIT          | 0.6 MiB       |      |
| `highlight.js`                | ^11.12.0         | BSD-3-Clause | 5.2 MiB       |      |
| `sucrase`                     | ^3.35.1          | MIT          | 1.1 MiB       |      |

#### Documents / PDF / OCR / spreadsheet

| dependency                | declared version              | licence      | unpacked size | note                                                                  |
| ------------------------- | ----------------------------- | ------------ | ------------- | --------------------------------------------------------------------- |
| `pdf-lib`                 | ^1.17.1                       | MIT          | 18.6 MiB      | WASM/font payload; verify served file <25 MiB                         |
| `@pdf-lib/fontkit`        | ^1.1.1                        | MIT          | 4.1 MiB       | WASM/font payload; verify served file <25 MiB                         |
| `pdfjs-dist`              | ^6.5.438                      | Apache-2.0   | 35.9 MiB      | unpacked >25 MiB; served chunk must stay under                        |
| `@neslinesli93/qpdf-wasm` | 0.3.1                         | ISC          | 1.3 MiB       |                                                                       |
| `docx`                    | ^9.16.2                       | MIT          | 19.7 MiB      |                                                                       |
| `docx-preview`            | ^0.4.1                        | Apache-2.0   | 0.9 MiB       |                                                                       |
| `mammoth`                 | ^1.13.0                       | BSD-2-Clause | 1.6 MiB       |                                                                       |
| `tesseract.js`            | ^7.0.0                        | Apache-2.0   | 1.3 MiB       |                                                                       |
| `tesseract.js-core`       | ^7.0.0                        | Apache-2.0   | 29.2 MiB      | unpacked >25 MiB; served chunk must stay under                        |
| `@tesseract.js-data/eng`  | ^1.0.0                        | MIT          | 13.2 MiB      |                                                                       |
| `xlsx`                    | `file:vendor/xlsx-0.20.3.tgz` | Apache-2.0   | 2.4 MB tgz    | vendored 0.20.3 (npm is frozen at 0.18.5); keep the tarball + licence |

#### Data / text / design

| dependency          | declared version | licence                 | unpacked size | note |
| ------------------- | ---------------- | ----------------------- | ------------- | ---- |
| `papaparse`         | ^5.7.1           | MIT                     | 0.3 MiB       |      |
| `js-yaml`           | ^5.5.0           | MIT                     | 1.6 MiB       |      |
| `json5`             | ^2.2.3           | MIT                     | 0.2 MiB       |      |
| `jsonpath-plus`     | ^11.3.0          | MIT                     | 0.8 MiB       |      |
| `smol-toml`         | ^1.9.1           | BSD-3-Clause            | 0.1 MiB       |      |
| `fast-xml-parser`   | ^5.12.1          | MIT                     | 1.3 MiB       |      |
| `@tmcw/togeojson`   | ^7.1.4           | BSD-2-Clause            | 0.4 MiB       |      |
| `hyparquet`         | ^1.34.1          | MIT                     | 0.3 MiB       |      |
| `mathjs`            | ^15.3.0          | Apache-2.0              | 9.1 MiB       |      |
| `simple-statistics` | ^8.0.0           | ISC                     | 1.3 MiB       |      |
| `decimal.js`        | ^10.6.0          | MIT                     | 0.3 MiB       |      |
| `d3-cloud`          | ^2.0.1           | BSD-3-Clause            | 0.1 MiB       |      |
| `diff`              | ^9.0.0           | BSD-3-Clause            | 0.6 MiB       |      |
| `marked`            | ^18.4.0          | MIT                     | 0.6 MiB       |      |
| `dompurify`         | ^3.5.1           | (MPL-2.0 OR Apache-2.0) | 1.6 MiB       |      |
| `turndown`          | ^7.2.5           | MIT                     | 0.2 MiB       |      |
| `figlet`            | ^1.13.0          | MIT                     | 18.1 MiB      |      |
| `cron-parser`       | ^5.10.7          | MIT                     | 0.2 MiB       |      |
| `cronstrue`         | ^3.54.0          | MIT                     | 1.3 MiB       |      |
| `culori`            | ^4.0.2           | MIT                     | 1.1 MiB       |      |
| `date-fns`          | ^4.4.0           | MIT                     | 10.4 MiB      |      |
| `fflate`            | ^0.8.3           | MIT                     | 0.8 MiB       |      |
| `svgo`              | ^4.1.0           | MIT                     | 1.4 MiB       |      |

#### Media / images

| dependency            | declared version | licence                                 | unpacked size | note                                          |
| --------------------- | ---------------- | --------------------------------------- | ------------- | --------------------------------------------- |
| `mp4-muxer`           | ^5.2.2           | MIT                                     | 0.1 MiB       |                                               |
| `mp4box`              | ^2.6.0           | BSD-3-Clause                            | 2.4 MiB       |                                               |
| `webm-muxer`          | ^5.1.4           | MIT                                     | 0.1 MiB       |                                               |
| `wasm-media-encoders` | 0.7.0            | MIT wrapper; `mp3.wasm` is **LGPL-3.0** | 2.8 MiB       | its only served file is the LGPL LAME encoder |
| `libheif-js`          | 1.23.5           | LGPL-3.0                                | 8.6 MiB       | **copyleft — never bundle**                   |
| `gifenc`              | ^1.0.3           | MIT                                     | 0.2 MiB       |                                               |
| `utif`                | ^3.1.0           | MIT                                     | 0.1 MiB       |                                               |
| `fast-png`            | ^8.0.0           | MIT                                     | 0.2 MiB       |                                               |
| `exifr`               | ^7.1.3           | MIT                                     | 1.2 MiB       |                                               |
| `piexifjs`            | ^1.0.6           | MIT                                     | 0.1 MiB       |                                               |
| `browser-id3-writer`  | ^6.4.0           | MIT                                     | 0.0 MiB       |                                               |
| `music-metadata`      | ^13.0.5          | MIT                                     | 1.3 MiB       |                                               |

#### Codecs / crypto / code

| dependency                     | declared version | licence      | unpacked size | note                                                  |
| ------------------------------ | ---------------- | ------------ | ------------- | ----------------------------------------------------- |
| `@noble/ciphers`               | ^2.4.0           | MIT          | 0.7 MiB       |                                                       |
| `@noble/hashes`                | ^2.4.0           | MIT          | 0.9 MiB       |                                                       |
| `hash-wasm`                    | ^4.13.0          | MIT          | 1.7 MiB       |                                                       |
| `jose`                         | ^6.2.19          | MIT          | 0.2 MiB       |                                                       |
| `asn1js`                       | ^4.1.0           | BSD-3-Clause | 0.2 MiB       |                                                       |
| `pkijs`                        | ^4.0.1           | BSD-3-Clause | 0.9 MiB       |                                                       |
| `bcryptjs`                     | ^3.0.3           | BSD-3-Clause | 0.1 MiB       |                                                       |
| `otpauth`                      | ^9.6.0           | MIT          | 1.0 MiB       |                                                       |
| `@zxcvbn-ts/core`              | ^4.3.0           | MIT          | 1.1 MiB       |                                                       |
| `@zxcvbn-ts/language-common`   | ^4.2.0           | MIT          | 1.8 MiB       |                                                       |
| `@zxcvbn-ts/language-en`       | ^4.1.2           | MIT          | 5.2 MiB       |                                                       |
| `jsqr`                         | ^1.4.0           | Apache-2.0   | 0.3 MiB       |                                                       |
| `qrcode`                       | ^1.5.4           | MIT          | 0.1 MiB       |                                                       |
| `jsbarcode`                    | ^3.12.3          | MIT          | 0.6 MiB       |                                                       |
| `graphql`                      | ^17.1.0          | MIT          | 6.4 MiB       |                                                       |
| `htmlhint`                     | ^1.9.2           | MIT          | 0.4 MiB       |                                                       |
| `regexp-tree`                  | ^0.1.27          | MIT          | 0.3 MiB       |                                                       |
| `sql-formatter`                | ^15.10.0         | MIT          | 3.0 MiB       |                                                       |
| `punycode`                     | ^2.3.1           | MIT          | 0.0 MiB       |                                                       |
| `unicode-character-name`       | ^1.0.0           | MIT          | 0.4 MiB       |                                                       |
| `unicode-character-properties` | ^1.0.1           | MIT          | 0.1 MiB       |                                                       |
| `unicode-emoji-json`           | ^0.9.0           | MIT          | 0.8 MiB       |                                                       |
| `uuid`                         | ^14.0.3          | MIT          | 0.1 MiB       |                                                       |
| `@kenjiuno/msgreader`          | ^1.29.0          | Apache-2.0   | 0.4 MiB       |                                                       |
| `postal-mime`                  | ^4.2.1           | MIT-0        | 1.3 MiB       | MIT-0, permissive variant (review allow-list wording) |
| `@zip.js/zip.js`               | ^2.25.1          | BSD-3-Clause | 8.3 MiB       |                                                       |
| `@sentry/browser`              | 11.23.0          | MIT          | 2.5 MiB       |                                                       |
| `@vercel/analytics`            | 2.0.1            | MIT          | 0.5 MiB       |                                                       |
| `bowser`                       | ^2.15.1          | MIT          | 0.3 MiB       |                                                       |
| `comlink`                      | ^4.4.2           | Apache-2.0   | 0.2 MiB       |                                                       |

### Copyleft: what is LGPL and which tools use it

OpenJellyKit ships both LGPL libraries as **separate, unmodified files**, which its own policy permits. Our [dependencies rule](../rules/dependencies.md) does **not**: "GPL, LGPL and AGPL code is never bundled". Porting either library is therefore out of bounds.

| Copyleft file                                           | Licence                                                                | Upstream          | Tools that load it                                                                                                                                            | Our decision                                                                                                                                                                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mp3/mp3.wasm` (LAME)                                   | **LGPL-3.0-or-later** (the `wasm-media-encoders@0.7.0` wrapper is MIT) | LAME 3.100        | `media/audio-to-mp3`, `wav-to-mp3`, `m4a-to-mp3`, `ogg-to-mp3`, `flac-to-mp3`, `video-to-mp3`, `ringtone-maker`, `extract-audio-from-video`, `voice-recorder` | **Do not port.** Our benchmark only needs WAV output (`audio-converter` → `media/audio-to-wav`, which is permissive). If MP3 is later wanted, find a permissive encoder or drop the output. |
| `heif/libheif.wasm` + `libheif.js` (libheif + libde265) | **LGPL-3.0**                                                           | libheif, libde265 | `image/heic-to-jpg`, `heic-to-png`, `heic-to-webp`, `pdf/heic-to-pdf`, `pdf/images-to-pdf`, `image/image-converter` (HEIC fallback)                           | **Do not port.** Our `image-convert` / `images-to-pdf` must either accept "HEIC only where Safari decodes it" or use a permissive decoder, which does not exist today at this quality.      |

Everything else is permissive. Two items are not on our allow-list as written: `geist` (OFL-1.1 font) and `postal-mime` (MIT-0). Both are permissive in effect, but the allow-list should be amended explicitly before bundling. `dompurify` is dual `(MPL-2.0 OR Apache-2.0)`, which fits.

### Size: anything over 25 MiB per file

No **single served file** is over 25 MiB. The largest vendored payloads are Tesseract's `tesseract-core-*-lstm.wasm.js` at **3.90 MB**, `libheif.wasm` at **1.46 MB**, `qpdf.wasm` at **1.33 MB**, and `pdf.worker.min.mjs` at **1.27 MB** (all under Cloudflare's per-file limit). Four npm **unpacked package directories** exceed 25 MiB — `next` 189.3 MiB, `lucide-react` 35.4 MiB, `pdfjs-dist` 35.9 MiB, `tesseract.js-core` 29.2 MiB — but each is a directory of many files, not one built file. `next` and `lucide-react` are not part of an engine port; tree-shaken icon imports and the PDF worker must still be checked per chunk against the ~50 KB tool budget.

## Coverage

Match order: exact slug first, then title/meaning. The 206 meaning matches are listed below; the 18 misses are listed after the per-category table.

| Benchmark category | Exact   | Under another slug | Not covered | Benchmark total |
| ------------------ | ------- | ------------------ | ----------- | --------------- |
| Image tools        | 50      | 33                 | 4           | 87              |
| PDF tools          | 20      | 37                 | 6           | 63              |
| Data tools         | 16      | 5                  | 4           | 25              |
| Developer tools    | 51      | 37                 | 3           | 91              |
| Text tools         | 53      | 7                  | 1           | 61              |
| Design tools       | 20      | 13                 | 0           | 33              |
| File tools         | 5       | 7                  | 0           | 12              |
| Utilities          | 46      | 33                 | 0           | 79              |
| Business tools     | 15      | 8                  | 0           | 23              |
| Social media tools | 16      | 1                  | 0           | 17              |
| Privacy & security | 14      | 6                  | 0           | 20              |
| Media tools        | 21      | 19                 | 0           | 40              |
| **Total**          | **327** | **206**            | **18**      | **551**         |

**Not covered (18):** `photo-editor` (layered crop/adjust/annotate editor), `image-redact`, `image-pixelate` (selected-area pixelate), `image-watermark-remover`, `pdf-studio` (all-in-one workspace), `pdf-viewer`, `pdf-watermark-remover` (already deferred in our tracker), `pdf-screenshot`, `pdf-flatten`, `pdf-presentation`, `csv-studio`, `json-studio`, `csv-chart`, `json-viewer`, `http-client`, `html-playground`, `javascript-playground`, `latex-editor` (already deferred: AGPL engines).

Two "under another slug" matches are feature-partial and should not be counted as free: `pdf-annotate` → `pdf/pdf-editor` (same editor, not a dedicated annotator) and `csv-studio`/`json-studio` were deliberately **not** mapped because the all-in-one workspace has no counterpart.

### Mapping file (benchmark slug → OpenJellyKit category/slug, 206 entries)

**Image tools** (33): `image-compress`→`image/image-compressor` · `image-convert`→`image/image-converter` · `image-resize`→`image/image-resizer` · `image-crop`→`image/image-cropper` · `image-rotate`→`image/image-rotator` · `image-metadata`→`image/image-metadata-viewer` · `remove-metadata`→`image/strip-image-metadata` · `image-optimizer`→`image/web-image-optimizer` · `batch-resize`→`image/batch-image-resizer` · `batch-convert`→`image/batch-image-converter` · `batch-compress`→`image/batch-image-compressor` · `image-split`→`image/image-splitter` · `image-combine`→`image/image-combiner` · `color-extractor`→`image/dominant-color-extractor` · `image-palette`→`image/palette-from-image` · `invert-image`→`image/invert-colors` · `duotone-generator`→`image/duotone-effect` · `emboss-image`→`image/emboss-effect` · `halftone-generator`→`image/halftone-effect` · `pixel-art-maker`→`image/pixel-art-effect` · `image-color-blindness`→`image/image-color-blindness-preview` · `image-transform`→`image/batch-image-transform` · `image-flip`→`image/image-flipper` · `batch-rotate`→`image/batch-image-rotate` · `batch-crop`→`image/batch-crop-to-ratio` · `image-border`→`image/image-border-frame` · `screenshot-stitch-vertical`→`image/stitch-screenshots-vertical` · `screenshot-stitch-horizontal`→`image/stitch-images-horizontal` · `macos-window-frame`→`image/mac-window-frame` · `remove-background`→`image/remove-solid-background` · `green-screen-remover`→`image/chroma-key-remover` · `add-caption`→`image/add-caption-to-image` · `placeholder-image`→`image/placeholder-image-generator`

**PDF tools** (37): `pdf-compress`→`pdf/compress-pdf` · `pdf-merge`→`pdf/merge-pdf` · `pdf-split`→`pdf/split-pdf` · `pdf-extract`→`pdf/extract-pdf-pages` · `pdf-delete-pages`→`pdf/delete-pdf-pages` · `pdf-reorder`→`pdf/reorder-pdf-pages` · `pdf-rotate`→`pdf/rotate-pdf` · `pdf-duplicate`→`pdf/duplicate-pdf-pages` · `pdf-reverse`→`pdf/reverse-pdf-pages` · `pdf-organizer`→`pdf/pdf-page-organizer` · `pdf-annotate`→`pdf/pdf-editor` · `pdf-sign`→`pdf/sign-pdf` · `pdf-inspector`→`pdf/pdf-metadata-editor` · `pdf-remove-metadata`→`pdf/remove-pdf-metadata` · `pdf-watermark`→`pdf/watermark-pdf` · `pdf-page-numbers`→`pdf/add-pdf-page-numbers` · `pdf-images`→`pdf/extract-pdf-images` · `pdf-delete-blank`→`pdf/remove-pdf-page-ranges` · `pdf-compare`→`pdf/compare-pdfs` · `pdf-redact`→`pdf/redact-pdf` · `pdf-add-date`→`pdf/pdf-date-stamp` · `pdf-bates`→`pdf/pdf-bates-numbering` · `pdf-structure`→`pdf/pdf-structure-inspector` · `pdf-version`→`pdf/pdf-version-checker` · `pdf-fonts`→`pdf/pdf-font-inspector` · `pdf-attachments`→`pdf/pdf-attachment-extractor` · `pdf-color-space`→`pdf/pdf-color-space-inspector` · `xlsx-to-pdf`→`pdf/excel-to-pdf` · `pdf-extract-odd-even`→`pdf/extract-odd-even-pages` · `pdf-unlock`→`pdf/unlock-pdf` · `pdf-protect`→`pdf/protect-pdf` · `pdf-change-password`→`pdf/change-pdf-password` · `pdf-restrict`→`pdf/restrict-pdf-permissions` · `pdf-crop`→`pdf/crop-pdf` · `pdf-resize`→`pdf/resize-pdf-pages` · `pdf-margins`→`pdf/add-pdf-margins` · `pdf-interleave`→`pdf/interleave-pdf-scans`

**Data tools** (5): `csv-duplicates`→`data/csv-duplicate-rows` · `csv-missing`→`data/csv-missing-values` · `csv-to-json`→`data/csv-json-converter` · `json-schema`→`data/json-schema-generator` · `standard-deviation`→`data/standard-deviation-calculator`

**Developer tools** (37): `regex-library`→`code/regex-pattern-library` · `base64-decode`→`code/base64-decoder` · `html-entities`→`code/html-entity-encoder` · `html-decode`→`code/html-entity-decoder` · `yaml-json`→`data/yaml-json-converter` · `cron-helper`→`code/cron-expression-helper` · `http-status`→`code/http-status-codes` · `mime-lookup`→`files/mime-type-lookup` · `user-agent`→`code/user-agent-parser` · `keyboard-tester`→`code/keyboard-event-inspector` · `hex-encoder`→`code/text-to-hex` · `hex-decoder`→`code/hex-to-text` · `binary-converter`→`code/text-to-binary` · `ascii-converter`→`code/text-to-ascii-codes` · `octal-converter`→`code/text-to-octal` · `unicode-converter`→`code/unicode-escape-converter` · `code-point-converter`→`code/unicode-code-points` · `base32-encoder`→`code/base32-codec` · `morse-code`→`text/morse-code-translator` · `unicode-inspector`→`code/unicode-character-inspector` · `json-escape`→`data/json-string-escape` · `json-unescape`→`data/json-string-unescape` · `json-path`→`data/jsonpath-tester` · `url-cleaner`→`code/tracking-link-cleaner` · `utm-cleaner`→`code/utm-remover` · `utm-builder`→`code/utm-link-builder` · `fetch-generator`→`code/fetch-code-generator` · `axios-generator`→`code/axios-code-generator` · `httpie-generator`→`code/httpie-command-generator` · `git-commands`→`code/git-command-reference` · `conventional-commit`→`code/conventional-commit-builder` · `git-branch-name`→`code/git-branch-name-generator` · `sql-in-clause`→`data/sql-in-clause-generator` · `mock-json`→`data/mock-json-generator` · `mock-csv`→`data/mock-csv-generator` · `cidr-splitter`→`code/subnet-splitter` · `ip-converter`→`code/ip-address-converter`

**Text tools** (7): `reading-time`→`text/reading-time-calculator` · `lorem-ipsum`→`text/lorem-ipsum-generator` · `find-replace`→`text/find-and-replace` · `markdown-toc`→`text/markdown-toc-generator` · `smart-quotes`→`text/smart-quotes-to-straight` · `small-caps-text`→`social/small-caps-generator` · `bubble-text`→`social/bubble-text-generator`

**Design tools** (13): `color-tools`→`design/color-converter` · `gradient-generator`→`design/css-gradient-generator` · `css-shadow`→`design/box-shadow-generator` · `border-radius`→`design/border-radius-generator` · `type-scale`→`design/type-scale-generator` · `font-inspector`→`design/font-preview` · `svg-tools`→`design/svg-viewer` · `spacing-calculator`→`design/spacing-scale-generator` · `clamp-generator`→`design/css-clamp-generator` · `px-to-rem`→`design/px-rem-em-converter` · `viewport-calculator`→`design/viewport-unit-calculator` · `grid-calculator`→`design/grid-snap-calculator` · `golden-ratio`→`design/golden-ratio-calculator`

**File tools** (7): `batch-images`→`files/batch-image-processor` · `zip-tool`→`files/zip-extractor` · `zip-create`→`files/zip-maker` · `file-size-analyzer`→`files/folder-size-analyzer` · `batch-rename`→`files/batch-file-rename` · `duplicate-files`→`files/duplicate-file-finder` · `folder-inspector`→`files/folder-overview`

**Utilities** (33): `unix-timestamp`→`calc/unix-timestamp-converter` · `aspect-ratio`→`calc/aspect-ratio-calculator` · `bytes-converter`→`calc/data-size-converter` · `percentage-change`→`calc/percentage-change-calculator` · `compound-interest`→`business/compound-interest-calculator` · `date-difference`→`calc/date-difference-calculator` · `timezone-converter`→`calc/time-zone-converter` · `dpi-calculator`→`calc/dpi-print-size-calculator` · `simple-interest`→`business/simple-interest-calculator` · `savings-goal`→`business/savings-goal-calculator` · `unit-price`→`calc/unit-price-comparison` · `vat-calculator`→`business/vat-sales-tax-calculator` · `weighted-average`→`data/weighted-average-calculator` · `gcd-lcm`→`calc/gcd-lcm-calculator` · `exponent-calculator`→`calc/exponent-root-calculator` · `quadratic-solver`→`calc/quadratic-equation-solver` · `split-bill`→`business/split-bill-calculator` · `qr-generator`→`social/qr-code-generator` · `wifi-qr`→`business/wifi-qr-code` · `vcard-qr`→`business/vcard-qr-code` · `qr-scanner`→`business/qr-code-scanner` · `ean-barcode`→`business/ean-13-barcode` · `upc-barcode`→`business/upc-a-barcode` · `iso-8601-formatter`→`calc/date-format-converter` · `relative-time`→`calc/relative-time-calculator` · `working-days`→`calc/working-days-calculator` · `add-days`→`calc/add-subtract-days` · `random-number`→`calc/random-number-generator` · `random-color`→`design/random-color-generator` · `random-name`→`calc/random-name-generator` · `roman-numerals`→`calc/roman-numeral-converter` · `timer`→`calc/countdown-timer` · `pace-calculator`→`calc/running-pace-calculator`

**Business tools** (8): `bill-generator`→`business/simple-bill-generator` · `packing-slip`→`business/packing-slip-generator` · `profit-margin`→`business/profit-margin-calculator` · `salary-calculator`→`business/salary-converter` · `conversion-rate`→`business/conversion-rate-calculator` · `invoice-hours`→`business/timesheet-to-invoice` · `purchase-order`→`business/purchase-order-generator` · `credit-note`→`business/credit-note-generator`

**Social media tools** (1): `og-image-maker`→`social/open-graph-image-maker`

**Privacy & security** (6): `random-string`→`security/random-string-generator` · `secret-generator`→`security/secret-key-generator` · `jwt-inspect`→`security/jwt-expiry-inspector` · `random-hex`→`security/random-hex-generator` · `random-base64`→`security/random-bytes-generator` · `file-hash`→`security/file-checksum`

**Media tools** (19): `audio-waveform`→`media/audio-waveform-image` · `video-inspector`→`media/video-metadata` · `video-frames`→`media/video-frame-extractor` · `video-thumbnails`→`media/video-thumbnail-grid` · `gif-frames`→`media/gif-frame-extractor` · `extract-audio`→`media/extract-audio-from-video` · `video-trim`→`media/trim-video` · `video-crop`→`media/crop-video` · `video-compress`→`media/compress-video` · `video-resize`→`media/resize-video` · `gif-maker-media`→`media/images-to-gif` · `audio-speed`→`media/audio-speed-changer` · `audio-tempo`→`media/audio-tempo-changer` · `audio-pitch`→`media/audio-pitch-shifter` · `stereo-to-mono`→`media/stereo-mono-converter` · `audio-converter`→`media/audio-to-wav` · `dtmf-generator`→`media/dtmf-tone-generator` · `video-rotate`→`media/rotate-flip-video` · `video-speed`→`media/video-speed-changer`

### OpenJellyKit tools we do not have (314)

By category: business 20, calc 35, code 18, data 24, design 23, files 20, image 35, media 40, pdf 35, security 21, social 21, text 22. `845 − (327 exact + 206 mapped − 2 duplicate targets) = 314`.

Top 30 most valuable extras, judged by a capability our catalogue lacks or a cheap adjacency to a PRD:

| #   | Tool                            | Why it is valuable                                       | Licence note                   |
| --- | ------------------------------- | -------------------------------------------------------- | ------------------------------ |
| 1   | `pdf/ocr-pdf`                   | OCR is not in our 551; Tesseract engine already vendored | Apache-2.0                     |
| 2   | `pdf/pdf-to-docx`               | Office output from PDF; adjacent to E05                  | permissive                     |
| 3   | `pdf/pdf-to-epub`               | Reflowable e-book output                                 | permissive                     |
| 4   | `pdf/pdf-to-markdown`           | LLM/notes-friendly text                                  | permissive                     |
| 5   | `pdf/pdf-to-csv`                | Tables out of PDFs                                       | permissive                     |
| 6   | `pdf/pdf-table-extractor`       | Table detection, high user value                         | permissive                     |
| 7   | `pdf/pdf-bookmarks-editor`      | Navigation editing                                       | permissive                     |
| 8   | `pdf/fill-pdf-form`             | Forms; fills a real gap in E05                           | permissive                     |
| 9   | `pdf/pdf-form-fields-inspector` | Companion to forms                                       | permissive                     |
| 10  | `pdf/rasterize-pdf`             | Page to image, feeds E04                                 | permissive                     |
| 11  | `pdf/pdf-link-extractor`        | Link audit                                               | permissive                     |
| 12  | `pdf/read-pdf-aloud`            | Browser TTS                                              | permissive                     |
| 13  | `pdf/search-multiple-pdfs`      | Batch search                                             | permissive                     |
| 14  | `pdf/combine-pdf-and-images`    | One-document workflow                                    | permissive                     |
| 15  | `pdf/pdf-to-pptx`               | Slides from PDF; partial fidelity                        | permissive                     |
| 16  | `data/csv-to-xlsx`              | Spreadsheet pipeline                                     | Apache-2.0 (`xlsx`)            |
| 17  | `data/xlsx-to-csv`              | Spreadsheet pipeline                                     | Apache-2.0                     |
| 18  | `data/excel-viewer`             | Read XLSX without conversion                             | Apache-2.0                     |
| 19  | `data/parquet-viewer`           | Columnar data viewer                                     | MIT (`hyparquet`)              |
| 20  | `files/docx-viewer`             | DOCX preview                                             | MIT (`docx-preview`)           |
| 21  | `files/odt-viewer`              | ODT preview                                              | permissive                     |
| 22  | `files/notebook-viewer`         | Jupyter preview                                          | permissive                     |
| 23  | `files/gzip-tool`               | gzip in/out                                              | MIT (`fflate`)                 |
| 24  | `files/encrypted-zip-creator`   | ZIP with password                                        | BSD-3 (`zip.js`)               |
| 25  | `code/html-to-jsx`              | React developer utility                                  | permissive                     |
| 26  | `code/javascript-formatter`     | Code formatting                                          | MIT (`prettier`)               |
| 27  | `code/typescript-to-javascript` | Transpile in browser                                     | MIT (`sucrase`)                |
| 28  | `code/graphql-formatter`        | GraphQL utility                                          | MIT (`graphql`)                |
| 29  | `business/gantt-chart-maker`    | Project schedule document                                | permissive                     |
| 30  | `media/images-to-video`         | Feeds E08 video pipeline                                 | MIT (`mp4-muxer`/`webm-muxer`) |

`media/audio-to-mp3` and the other MP3 tools are **not** in the top 30 because their only encoder is LGPL LAME.

## Port plan

Ordered for coverage per unit of effort and dependency order. "Measured" is the number of our 551 whose mapped OpenJellyKit tool imports that engine group's engines; it **understates** the unlock because 93 matched tools implement their logic locally, and porting a tool's `logic.ts` does not require it to import an engine. The "estimate" is the PRD target from [PRD-TRACKER](../prds/PRD-TRACKER.md).

1. **E01 — Text / case / fancy text / Markdown / JSON / CSV.** 19 engines, 8,766 LOC, 20 test files, measured 7. Port the pure ones first (`text-case`, `text-lines`, `text-stats`, `csv*`, `json-*`, `markdown`, `prettier-format`, `line-diff`); `table-formats`, `xml-*`, `html-markdown` need a DOM adapter. **Estimate: ~150 benchmark tools.** Lowest licence risk; papaparse/marked/turndown/DOMPurify/prettier are all allowed. This is the substrate other groups use.
2. **E02 — Calculators + dates.** 16 engines, 4,370 LOC, 17 tests, measured 18. All pure TS except `timer-clock` (WebAudio beep). `calendar-date`, `time-zones`, `time-span`, `integer-math`, `rational*`, `decimal-*`, `descriptive-stats`, `compound-growth`, `ad-metrics`. **Estimate: ~75 tools.** Best measured-coverage-per-LOC of the large groups; port immediately after E01.
3. **E06 — Design.** 5 engines, 1,350 LOC, 5 tests, measured 9. `culori` (MIT) for colour, pure CSS/SVG emitters. **Estimate: ~33 tools.** Tiny effort; do it in the same slice as E01 if capacity allows.
4. **E03 — Codecs, crypto, JWT, keys, generators.** 12 engines, 6,821 LOC, 13 tests, measured 14. `byte-recipe`, `byte-codec`, `base64`, `secure-random`, `password-encryption` (WebCrypto), `x509-fields`, `ip-address`, `regex-run`, `curl-command`/`http-request`/`sql-emit`, `qr-matrix`. All deps permissive. **Estimate: ~110 tools.** Most tool logic is tool-local, so port the engines plus the code generators as configs.
5. **E04 — Raster pipeline + effects + templates.** 18 engines, 10,894 LOC, 20 tests, measured 28. 9 engines are canvas-bound (`image-canvas`, `pixel-effects`, `image-filters`, `image-tone`, `image-keying`, `image-text-layer`, `color-quantize`, `screenshot-frame`, `color-vision`); isolate one canvas adapter. `gif-encode`/`gif-decode`/`ico-file`/`image-diff` are pure. **Estimate: ~105 tools.** Does **not** solve AVIF output: OpenJellyKit uses browser codecs only, exactly the gap our feasibility study says needs `@jsquash`.
6. **E07 — Files.** 4 engines, 2,279 LOC, 5 tests, measured 0 (file tools are tool-local). `hex-dump`, `byte-order-mark`, `folder-entries` are pure; zip/hash/file-type come from our own PRD libraries. **Estimate: ~12 tools.** Small, but not much engine reuse.
7. **E05 — PDF + business documents.** 19 engines, 21,529 LOC, 32 tests, measured 26. `pdf-pages`, `pdf-compose`, `pdf-inspect`, `pdf-text`, `pdf-form`, `pdf-stamp`, `pdf-geometry`, `pdf-page-geometry`, `pdf-imposition`, `pdf-security` (qpdf-wasm ISC; qpdf Apache-2.0), `pdf-recompress`, plus `business-docs`/`ledger-document`/`paper-size`/`page-marks`. `pptx-slides` is high quality but **review** because our `pptx-to-pdf` is already deferred for fidelity. `spreadsheet-workbook` is **review** because of the vendored `xlsx@0.20.3` tarball. **Estimate: ~75 tools.** Heaviest pure group; port after E04 (PDF page raster feeds image extraction).
8. **E08 — Media.** 11 engines, 21,265 LOC, 30 tests, measured 18. `video-transcode` alone is 8,276 LOC and 9 tests, and every engine is browser-bound (WebCodecs, Web Audio, MediaRecorder, Worker). **Estimate: ~40 tools.** Port last; test in Chromium/Safari/Firefox because codec support is the product. Replace the LGPL LAME path with WAV-only or a permissive encoder, and do not ship libheif.

### Attribution and adaptation notes (required)

- OpenJellyKit is MIT: include "Copyright (c) 2026 Open Jellykit contributors" plus the MIT permission notice in each ported file (or a `LICENSE-OpenJellyKit` alongside a `NOTICE` that lists the files), and keep the notice in the built output's source maps.
- Port `logic.ts`, `meta.ts`, `strings.ts` and engine files; **do not port `Tool.tsx`** — it is coupled to their UI kit. Rewrite tool pages with our [UI SDK](../skills/ui-sdk/SKILL.md) and design tokens.
- 91 of 106 engines import OJ's internal `@/lib` (errors, files, worker); the remaining 15 are standalone or import sibling engines. Budget a small shared compatibility layer (`ToolError`, byte/file helpers, worker RPC) before the first engine lands.
- The vendored payloads (`pdfjs`, `qpdf`, `tesseract`, `xlsx`, `wasm-media-encoders`, `libheif-js`) are copied by their `scripts/copy-vendor.mjs` and pinned in `vendor-manifest.json` with SHA-256; reuse that manifest pattern and re-verify each hash.

## Sources

- OpenJellyKit source, read-only clone: `C:/Users/patel/Desktop/personal/16tools.site/.internal/reference/openjellykit` ([GitHub](https://github.com/OpenJellyKit/openjellykit)); [LICENSE](https://github.com/OpenJellyKit/openjellykit/blob/main/LICENSE); [package.json](https://github.com/OpenJellyKit/openjellykit/blob/main/package.json); [vendor-manifest.json](https://github.com/OpenJellyKit/openjellykit/blob/main/vendor-manifest.json).
- [MIT License](https://opensource.org/license/mit).
- [npm registry](https://www.npmjs.com/) metadata for every dependency, checked 2026-12-13 with `npm view <pkg> license version dist.unpackedSize`.
- Key packages: [pdf-lib](https://www.npmjs.com/package/pdf-lib), [pdfjs-dist](https://www.npmjs.com/package/pdfjs-dist), [@neslinesli93/qpdf-wasm](https://www.npmjs.com/package/@neslinesli93/qpdf-wasm), [tesseract.js](https://www.npmjs.com/package/tesseract.js), [libheif-js](https://www.npmjs.com/package/libheif-js), [wasm-media-encoders](https://www.npmjs.com/package/wasm-media-encoders), [xlsx](https://www.npmjs.com/package/xlsx), [culori](https://www.npmjs.com/package/culori), [svgo](https://www.npmjs.com/package/svgo), [papaparse](https://www.npmjs.com/package/papaparse), [marked](https://www.npmjs.com/package/marked), [turndown](https://www.npmjs.com/package/turndown), [DOMPurify](https://www.npmjs.com/package/dompurify), [mp4box](https://www.npmjs.com/package/mp4box), [mp4-muxer](https://www.npmjs.com/package/mp4-muxer), [webm-muxer](https://www.npmjs.com/package/webm-muxer).
- [LAME](https://lame.sourceforge.io/) and [GNU LGPL-3.0](https://www.gnu.org/licenses/lgpl-3.0.html); [libheif](https://github.com/strukturag/libheif) (LGPL-3.0).
- [qpdf](https://qpdf.readthedocs.io/) (Apache-2.0); [pdf.js](https://github.com/mozilla/pdf.js) (Apache-2.0); [Tesseract](https://github.com/tesseract-ocr/tesseract) (Apache-2.0); [SheetJS licence](https://docs.sheetjs.com/docs/miscellaneous/license/).
- [MDN WebCodecs API](https://developer.mozilla.org/en-US/docs/Web/API/WebCodecs_API); [MDN OffscreenCanvas](https://developer.mozilla.org/en-US/docs/Web/API/OffscreenCanvas); [MDN Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API); [Cloudflare Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
- Our constraints: [AGENTS.md](../../AGENTS.md), [dependencies rule](../rules/dependencies.md), [engines rule](../rules/engines.md), [PRD tracker](../prds/PRD-TRACKER.md), [feasibility study](2026-12-13-tool-feasibility.md), [benchmark catalogue](2026-12-13-benchmark-catalogue.txt).
