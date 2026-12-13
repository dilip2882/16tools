# Research: Data (25), Text (61), Design (33) tools

## Summary

- Counts: OK 114, OK-WASM 3 (font-inspector, svg-optimizer, csv-studio large-file mode), HARD 1 (latex-editor), NEEDS-SERVER 0, CAVEAT 1 (color-blindness-simulator accuracy).
- Hardest: `latex-editor` — only in-browser TeX engines (SwiftLaTeX, BusyTeX/texlyre-busytex) are AGPL-3.0 and ship 32 MB WASM + 90–400 MB data packages, with individual files well over the 25 MiB CF limit; no permissive alternative exists (TeX Live itself is GPL). Must be hosted from an external bucket (R2/CDN) and the whole tool flagged copyleft.
- `csv-studio` large files need a Web Worker (papaparse) + virtualised grid; fine.
- `json-schema` inference is hand-rolled (no maintained small lib); `json-diff` via jsondiffpatch.
- Markdown rendering: marked + DOMPurify; HTML→MD via turndown.
- All other tools are pure browser JS/CSS/canvas.

Can every tool in this batch run fully in the browser on Cloudflare static hosting? Yes except `latex-editor`, which is browser-runnable but AGPL + oversized assets (host assets externally; keep tool optional).

## Shared engines

- **CSV/Tabular engine**: papaparse@5.7.1 (MIT, 274 KB) in a Web Worker; @tanstack/virtual-core@3.14 (MIT) for virtualised grid; ajv@8.20.0 for validation. Slugs: csv-studio, csv-analyzer, csv-cleaner, csv-chart, csv-duplicates, csv-missing, csv-split-column, csv-merge-columns, csv-sort-filter, csv-to-json, json-to-csv, tsv-to-csv, csv-to-tsv, csv-delimiter-converter, csv-validator, csv-formatter, csv-to-sql, statistics-calculator, standard-deviation, percentile-calculator.
- **JSON engine**: native JSON + ajv@8.20.0; jsondiffpatch@0.7.7 for diff. Slugs: json-studio, json-formatter, json-validator, json-viewer, json-schema, json-diff, json-minifier, json-sort-keys, json-flatten, json-unflatten, json-escape, json-unescape, json-path, json-to-typescript, json-to-sql, mock-json.
- **Markdown engine**: marked@18.4.1 (MIT) + dompurify@3.5.1 (MPL-2.0/Apache-2.0); turndown@7.2.5 (MIT) for HTML→MD. Slugs: markdown-editor, markdown-preview, markdown-to-html, html-to-markdown, markdown-toc, markdown-link-extractor, markdown-formatter, markdown-diff.
- **LaTeX engine**: texlyre-busytex (AGPL-3.0) OR SwiftLaTeX (AGPL). Slugs: latex-editor. (HARD)
- **Font engine**: opentype.js@2.0.2 (MIT, 3.7 MB) for parsing local fonts. Slugs: font-inspector, font-pairing.
- **SVG engine**: svgo@4.1.0 (MIT) browser build. Slugs: svg-optimizer, svg-inspector, svg-tools.
- **Colour engine**: culori@4.0.2 (MIT) (preferred over chroma-js). Slugs: color-tools, palette-generator, gradient-generator, contrast-checker, color-blindness-simulator, background-generator, mesh-gradient-generator.
- **Text case engine**: pure JS Unicode-aware transforms + Intl. Slugs: all case converters.
- **Fancy text engine**: static Unicode codepoint maps. Slugs: fancy-text-generator, bold-text-generator, italic-text-generator, cursive-text-generator, strikethrough-text, upside-down-text, small-caps-text, bubble-text, fancy-to-plain-text.

## Tools

| slug                       | verdict | engine      | key libs / APIs                 | caveats                                                                   |
| -------------------------- | ------- | ----------- | ------------------------------- | ------------------------------------------------------------------------- |
| csv-studio                 | OK-WASM | CSV/Tabular | papaparse, virtual grid         | worker for >10MB                                                          |
| json-studio                | OK      | JSON        | native JSON, ajv                | -                                                                         |
| csv-analyzer               | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-cleaner                | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-chart                  | OK      | CSV/Tabular | papaparse + chart.js            | -                                                                         |
| csv-duplicates             | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-missing                | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-split-column           | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-merge-columns          | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-sort-filter            | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-to-json                | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| json-to-csv                | OK      | JSON        | native                          | flatten                                                                   |
| json-formatter             | OK      | JSON        | native                          | -                                                                         |
| json-validator             | OK      | JSON        | ajv                             | -                                                                         |
| json-viewer                | OK      | JSON        | native                          | -                                                                         |
| json-schema                | OK      | JSON        | hand-rolled inference           | no small lib; ajv to validate                                             |
| json-diff                  | OK      | JSON        | jsondiffpatch                   | -                                                                         |
| tsv-to-csv                 | OK      | CSV/Tabular | native                          | -                                                                         |
| csv-to-tsv                 | OK      | CSV/Tabular | native                          | -                                                                         |
| csv-delimiter-converter    | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-validator              | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| csv-formatter              | OK      | CSV/Tabular | papaparse                       | -                                                                         |
| statistics-calculator      | OK      | CSV/Tabular | native JS                       | -                                                                         |
| standard-deviation         | OK      | CSV/Tabular | native JS                       | -                                                                         |
| percentile-calculator      | OK      | CSV/Tabular | native JS                       | -                                                                         |
| markdown-editor            | OK      | Markdown    | marked + DOMPurify              | sanitize                                                                  |
| markdown-preview           | OK      | Markdown    | marked + DOMPurify              | -                                                                         |
| latex-editor               | HARD    | LaTeX       | texlyre-busytex/SwiftLaTeX      | AGPL-3.0; 32MB WASM + 90-400MB data; files >25MiB; host externally        |
| text-cleaner               | OK      | Text        | native                          | -                                                                         |
| text-analyzer              | OK      | Text        | native + Intl.Segmenter         | segmenter Baseline? CAVEAT: Firefox/Safari support varies; fallback regex |
| word-counter               | OK      | Text        | native                          | -                                                                         |
| character-counter          | OK      | Text        | TextEncoder                     | bytes                                                                     |
| reading-time               | OK      | Text        | native                          | -                                                                         |
| remove-duplicate-lines     | OK      | Text        | native                          | -                                                                         |
| sort-lines                 | OK      | Text        | native                          | natural sort via Intl.Collator                                            |
| reverse-lines              | OK      | Text        | native                          | -                                                                         |
| remove-empty-lines         | OK      | Text        | native                          | -                                                                         |
| extract-urls               | OK      | Text        | regex                           | -                                                                         |
| extract-emails             | OK      | Text        | regex                           | -                                                                         |
| extract-hashtags           | OK      | Text        | regex                           | -                                                                         |
| extract-mentions           | OK      | Text        | regex                           | -                                                                         |
| case-converter             | OK      | Text case   | native + toLocale               | -                                                                         |
| camel-case                 | OK      | Text case   | native                          | -                                                                         |
| pascal-case                | OK      | Text case   | native                          | -                                                                         |
| snake-case                 | OK      | Text case   | native                          | -                                                                         |
| kebab-case                 | OK      | Text case   | native                          | -                                                                         |
| slug-generator             | OK      | Text case   | native                          | -                                                                         |
| lorem-ipsum                | OK      | Text        | native                          | -                                                                         |
| text-diff                  | OK      | Text        | diff (npm diff)                 | -                                                                         |
| find-replace               | OK      | Text        | RegExp                          | -                                                                         |
| line-numbers               | OK      | Text        | native                          | -                                                                         |
| whitespace-visualizer      | OK      | Text        | native                          | -                                                                         |
| markdown-to-html           | OK      | Markdown    | marked + DOMPurify              | -                                                                         |
| html-to-markdown           | OK      | Markdown    | turndown                        | sanitize input first                                                      |
| markdown-toc               | OK      | Markdown    | marked                          | -                                                                         |
| markdown-link-extractor    | OK      | Markdown    | marked                          | -                                                                         |
| markdown-formatter         | OK      | Markdown    | marked                          | -                                                                         |
| duplicate-word-finder      | OK      | Text        | native                          | -                                                                         |
| repeated-phrase-finder     | OK      | Text        | native n-gram                   | -                                                                         |
| shuffle-lines              | OK      | Text        | crypto.getRandomValues          | -                                                                         |
| trim-whitespace            | OK      | Text        | native                          | -                                                                         |
| remove-extra-spaces        | OK      | Text        | native                          | -                                                                         |
| strip-html-tags            | OK      | Text        | DOMParser                       | -                                                                         |
| smart-quotes               | OK      | Text        | native map                      | -                                                                         |
| extract-numbers            | OK      | Text        | regex                           | -                                                                         |
| extract-phone-numbers      | OK      | Text        | regex (libphonenumber optional) | libphonenumber-js heavy                                                   |
| constant-case              | OK      | Text case   | native                          | -                                                                         |
| dot-case                   | OK      | Text case   | native                          | -                                                                         |
| path-case                  | OK      | Text case   | native                          | -                                                                         |
| lowercase                  | OK      | Text case   | toLocaleLowerCase               | -                                                                         |
| uppercase                  | OK      | Text case   | toLocaleUpperCase               | -                                                                         |
| title-case                 | OK      | Text case   | native                          | -                                                                         |
| sentence-case              | OK      | Text case   | native                          | -                                                                         |
| sentence-counter           | OK      | Text        | Intl.Segmenter                  | CAVEAT: segmenter support                                                 |
| paragraph-counter          | OK      | Text        | native                          | -                                                                         |
| line-counter               | OK      | Text        | native                          | -                                                                         |
| markdown-diff              | OK      | Markdown    | diff                            | -                                                                         |
| fancy-text-generator       | OK      | Fancy text  | unicode maps                    | -                                                                         |
| bold-text-generator        | OK      | Fancy text  | unicode maps                    | -                                                                         |
| italic-text-generator      | OK      | Fancy text  | unicode maps                    | -                                                                         |
| cursive-text-generator     | OK      | Fancy text  | unicode maps                    | -                                                                         |
| strikethrough-text         | OK      | Fancy text  | combining marks                 | -                                                                         |
| upside-down-text           | OK      | Fancy text  | unicode maps                    | -                                                                         |
| small-caps-text            | OK      | Fancy text  | unicode maps                    | -                                                                         |
| bubble-text                | OK      | Fancy text  | unicode maps                    | -                                                                         |
| fancy-to-plain-text        | OK      | Fancy text  | reverse maps                    | -                                                                         |
| color-tools                | OK      | Colour      | culori                          | -                                                                         |
| palette-generator          | OK      | Colour      | culori                          | -                                                                         |
| gradient-generator         | OK      | Colour      | culori + CSS                    | -                                                                         |
| css-shadow                 | OK      | Design      | native CSS                      | -                                                                         |
| border-radius              | OK      | Design      | native CSS                      | -                                                                         |
| contrast-checker           | OK      | Colour      | culori (WCAG)                   | -                                                                         |
| type-scale                 | OK      | Design      | native                          | -                                                                         |
| font-pairing               | OK      | Design      | Google Fonts CSS (CORS ok)      | network                                                                   |
| font-inspector             | OK-WASM | Font        | opentype.js 2.0.2               | 3.7MB lazy                                                                |
| svg-tools                  | OK      | SVG         | DOMParser                       | -                                                                         |
| svg-optimizer              | OK-WASM | SVG         | svgo 4.1.0                      | browser build                                                             |
| svg-to-png                 | OK      | SVG         | canvas + Image                  | -                                                                         |
| svg-inspector              | OK      | SVG         | DOMParser                       | -                                                                         |
| spacing-calculator         | OK      | Design      | native                          | -                                                                         |
| text-shadow-generator      | OK      | Design      | native CSS                      | -                                                                         |
| glassmorphism-generator    | OK      | Design      | native CSS                      | -                                                                         |
| neumorphism-generator      | OK      | Design      | native CSS                      | -                                                                         |
| neo-brutalism-generator    | OK      | Design      | native CSS                      | -                                                                         |
| css-button-generator       | OK      | Design      | native CSS                      | -                                                                         |
| css-blob-generator         | OK      | Design      | native CSS                      | -                                                                         |
| css-noise-generator        | OK      | Design      | SVG filter                      | -                                                                         |
| clamp-generator            | OK      | Design      | native                          | -                                                                         |
| responsive-font-calculator | OK      | Design      | native                          | -                                                                         |
| color-blindness-simulator  | CAVEAT  | Colour      | culori + matrices               | approximate; not diagnostic                                               |
| background-generator       | OK      | Design      | canvas                          | -                                                                         |
| mesh-gradient-generator    | OK      | Design      | canvas                          | -                                                                         |
| pattern-generator          | OK      | Design      | SVG/canvas                      | -                                                                         |
| noise-texture-generator    | OK      | Design      | canvas                          | -                                                                         |
| css-pattern-generator      | OK      | Design      | native CSS                      | -                                                                         |
| px-to-rem                  | OK      | Design      | native                          | -                                                                         |
| viewport-calculator        | OK      | Design      | native                          | -                                                                         |
| grid-calculator            | OK      | Design      | native                          | -                                                                         |
| golden-ratio               | OK      | Design      | native                          | -                                                                         |

## Licences

- papaparse 5.7.1 — MIT
- @tanstack/virtual-core 3.14.34 — MIT
- ajv 8.20.0 — MIT
- jsondiffpatch 0.7.7 — MIT
- marked 18.4.1 — MIT
- dompurify 3.5.1 — MPL-2.0 OR Apache-2.0
- turndown 7.2.5 — MIT
- opentype.js 2.0.2 — MIT
- svgo 4.1.0 — MIT
- culori 4.0.2 — MIT
- chroma-js 3.3.0 — BSD-3-Clause AND Apache-2.0
- texlyre-busytex — AGPL-3.0 (GPL-family, FLAGGED)
- SwiftLaTeX — AGPL (GPL-family, FLAGGED)
- json-schema 0.4.0 — AFL-2.1 OR BSD-3-Clause

## Sources

- https://www.npmjs.com/package/papaparse
- https://www.npmjs.com/package/@tanstack/virtual-core
- https://www.npmjs.com/package/marked
- https://www.npmjs.com/package/markdown-it
- https://www.npmjs.com/package/dompurify
- https://www.npmjs.com/package/turndown
- https://www.npmjs.com/package/jsondiffpatch
- https://www.npmjs.com/package/ajv
- https://www.npmjs.com/package/opentype.js
- https://www.npmjs.com/package/fontkit
- https://www.npmjs.com/package/svgo
- https://www.npmjs.com/package/culori
- https://www.npmjs.com/package/chroma-js
- https://github.com/TeXlyre/texlyre-busytex
- https://github.com/SwiftLaTeX/SwiftLaTeX
- MDN: Intl.Segmenter, DOMPurify, canvas
