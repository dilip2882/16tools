# Utilities (79), Business (23), Social (17) — feasibility

Range: catalogue lines 401-525. 119 tools.

## Summary

| Verdict      | Count   |
| ------------ | ------- |
| OK           | 104     |
| OK-WASM      | 11      |
| CAVEAT       | 4       |
| NEEDS-SERVER | 0       |
| HARD         | 0       |
| **Total**    | **119** |

Every tool in this batch can run fully client-side on Cloudflare Workers Static Assets with no backend. The only
network requirement is normal static asset loading; camera scanning needs HTTPS (which the deployment provides) and a
user gesture, and nothing needs `SharedArrayBuffer`, so no COOP/COEP `_headers` entry is required.

**Hardest tools and why**

1. **QR Code Scanner** (`qr-scanner`) — `BarcodeDetector` is not a dependable baseline API: MDN/BCD shows Firefox has
   none, Safari 17 only behind the "Shape Detection API" preference, and even desktop Chrome is partial (ChromeOS and
   macOS only; Chrome on Windows/Linux lacks it). The real engine must be a lazy WASM/JS decoder. `zxing-wasm` reader
   WASM is 958,792 B (937 KiB) plus 44,894 B JS (MIT); `jsQR` is a 130,594 B minified QR-only alternative
   (Apache-2.0). Camera lifecycle, image-orientation handling and iOS Safari behaviour are where the bugs will be.
2. **Invoice / receipt / quote / PO family** (10 document tools) — no native PDF writer; needs a lazy PDF engine.
   `pdf-lib` is 525,099 B min + `@pdf-lib/fontkit` 758,440 B min + an embedded TTF (Noto Sans, OFL-1.1) to print ₹;
   `@react-pdf/renderer` is 1,250,719 B min / 457,475 B gzip and needs React. Layout/table drawing is manual unless we
   add `jspdf-autotable`.
3. **Working Days Calculator** — the arithmetic is trivial, but public-holiday data is the blocker. `date-holidays`
   data is **CC BY-SA 4.0** (share-alike), not plain permissive; safe options are user-entered holidays plus small
   bundled sets (`Nager.Date` MIT, `@18f/us-federal-holidays` CC0, `@holiday-jp/holiday_jp` MIT).
4. **Inflation Calculator** — must bundle a static CPI series and refresh it at build time. US BLS CPI is public
   domain; World Bank datasets are CC BY 4.0 (attribution); UK ONS is OGL v3. It also needs a clear "national average,
   not your personal basket" caveat.
5. **Social Image Maker / platform-size tools** — exact canvas sizes are easy, but correct text wrapping, web fonts
   loaded _before_ drawing (`document.fonts.load` then `document.fonts.ready`), safe areas and export quality are the
   work. No library required; `Konva` (197,225 B min, MIT) is optional for draggable layers.
6. **World Clock / Time Zone Converter** — no tz database download needed: `Intl` already contains the IANA/ICU data.
   `Intl.supportedValuesOf('timeZone')` is Baseline since March 2022 and `timeZoneName: 'longOffset'` is Chrome 95 /
   Firefox 91 / Safari 15.4. The work is the static city→zone mapping and DST edge cases, not the data.

**Overall:** yes — all 119 tools are browser-only and static-hostable. Largest lazy asset is the zxing reader WASM at
~0.96 MiB (full build 1.44 MiB), far under the 25 MiB per-file limit; total new tool assets are a few MB, far under
20,000 files.

## Shared engines

### E1 — CALC: numeric/calculator core (pure TypeScript)

Used by ~57 tools. One decimal-safe arithmetic module (integer cents for money; `decimal.js@10.6.0` MIT, 284,347 B
unpacked, only if we want exact decimal math), unit-factor tables, finance formulas, BigInt number theory.
Browser APIs: none beyond JS `BigInt`, `Math`, `Intl.NumberFormat`.
Slugs: `unix-timestamp`, `aspect-ratio`, `scientific-calculator-pro`, all 8 unit converters (`unit-converter`,
`length-converter`, `weight-converter`, `temperature-converter`, `speed-converter`, `area-converter`,
`volume-converter`, `bytes-converter`), `percentage-calculator`, `percentage-change`, `ratio-calculator`,
`compound-interest`, `cagr-calculator`, `loan-calculator`, `emi-calculator`, `discount-calculator`, `tip-calculator`,
`time-calculator`, `dpi-calculator`, `resolution-calculator`, `scientific-calculator`, `simple-interest`,
`sip-calculator`, `savings-goal`, `rule-of-72`, `unit-price`, `vat-calculator`, `average-calculator`,
`weighted-average`, `prime-checker`, `gcd-lcm`, `factorial-calculator`, `exponent-calculator`,
`logarithm-calculator`, `modulo-calculator`, `quadratic-solver`, `fraction-calculator`, `split-bill`,
`proportion-calculator`, `mortgage-calculator`, `number-base-converter`, `roman-numerals`, `bmi-calculator`,
`calorie-calculator`, `fuel-cost-calculator`, `electricity-cost-calculator`, `pace-calculator`, plus all 15 business
calculators (`profit-margin`, `markup-calculator`, `break-even-calculator`, `revenue-calculator`,
`commission-calculator`, `salary-calculator`, `roi-calculator`, `roas-calculator`, `conversion-rate`, `ctr-calculator`,
`cpm-calculator`, `cpc-calculator`, `freelance-rate-calculator`).

### E2 — DATE: dates, durations, time zones (Intl only, no tz download)

`Intl.DateTimeFormat` (`timeZone`, `timeZoneName: 'longOffset'`), `Intl.supportedValuesOf('timeZone')`,
`Intl.RelativeTimeFormat`, UTC day-number arithmetic (`Date.UTC`), manual ISO-8601 week/RFC 2822 formatting.
No library needed. `@js-temporal/polyfill@0.5.1` (ISC, 242,064 B UMD) is optional if we want a cleaner API, but the
browser floor (Chrome 111 / Firefox 114 / Safari 16.4) predates native Temporal, so it would be extra weight.
Slugs: `date-difference`, `timezone-converter`, `world-clock`, `week-number`, `iso-8601-formatter`,
`relative-time`, `countdown-timer`, `duration-calculator`, `working-days`, `add-days`, `age-calculator`.

### E3 — TIMER: monotonic timers and alarms

`performance.now()` for elapsed time, absolute epoch targets (not interval counting) so background throttling does
not drift, WebAudio oscillator for alarms (unlock `AudioContext` on the first click), optional Notifications API.
Slugs: `stopwatch`, `timer`, `pomodoro-timer`, `countdown-timer`.

### E4 — QR: QR generation

Libraries: `qrcode@1.5.4` MIT (24,763 B bundled ESM; 135,364 B unpacked) for plain QR with `toCanvas`,
`toDataURL` (PNG/JPEG/WebP) and `toString(..., {type:'svg'})`; `qr-code-styling@1.9.2` MIT (48,174 B lib / 70,409 B
ESM) when we want logo, dot styles, gradients and PNG/SVG export. `qrcode-generator@2.0.4` MIT (~57 KB UMD entry, measured on 1.4.x)
is a lightweight fallback with SVG/Data-URL output.
Payload builders are ours: URL/text, `WIFI:T:WPA;S:<ssid>;P:<pass>;H:true;;` (escape `\ ; , : "`), vCard 3.0
(`BEGIN:VCARD … END:VCARD`, best cross-platform compatibility) or MECARD (shorter).
Slugs: `qr-generator`, `wifi-qr`, `vcard-qr`.

### E5 — QRSCAN: decoding QR/1D from image and camera

Primary: native `BarcodeDetector` when present (fast path only). Universal fallback: `zxing-wasm@3.1.9` MIT —
reader WASM 958,792 B, reader JS 44,894 B; full WASM 1,442,702 B if we also want 1D/DataMatrix in one binary.
Alternative: `jsQR@1.4.0` Apache-2.0, 130,594 B min (QR only, no WASM). `qr-scanner@1.4.2` MIT (16,082 B UMD +
43,994 B worker) wraps camera + BarcodeDetector + jsQR nicely, QR only. `barcode-detector@3.2.6` MIT (295,942 B
unpacked) is a `BarcodeDetector`-shaped polyfill over `zxing-wasm`, useful for one code path.
Camera: `getUserMedia` (secure context + user gesture), `createImageBitmap`/canvas for still images; no COOP/COEP.
Slug: `qr-scanner`.

### E6 — BAR: 1D barcode generation

`jsbarcode@3.12.3` MIT, 66,420 B all-formats min: CODE128, EAN-13, EAN-8, UPC-A, CODE39, ITF, MSI, Pharmacode,
Codabar; renders SVG/canvas and validates/computes EAN/UPC check digits. Use `bwip-js@4.11.4` MIT (1,112,458 B min)
only if we need 100+ symbologies (GS1-128, PDF417, DataMatrix, postal). Both permissive; JsBarcode is the default.
Slugs: `barcode-generator`, `ean-barcode`, `upc-barcode`.

### E7 — PDFDOC: invoice/receipt/quote/PO PDFs + local drafts

Recommended `pdf-lib@1.17.1` MIT (525,099 B min) with `@pdf-lib/fontkit@1.1.1` MIT (758,440 B min) and a bundled
Noto Sans TTF (OFL-1.1) for ₹ and non-ASCII; `embedFont(bytes, {subset:true})` keeps output small; manual line/table
layout; `embedPng`/`embedJpg` for logos. Alternative `jspdf@4.2.1` MIT (420,165 B min) + `jspdf-autotable@5.0.9`
MIT (35,569 B min): easier tables, but the 14 built-in fonts are ASCII-only and a custom TTF must be added via
`addFileToVFS`/`addFont` for ₹; no complex-script shaping. `@react-pdf/renderer@4.9.2` MIT (1,250,719 B min /
457,475 B gzip, 13 deps, needs React) gives flexbox layout and `Font.register`, at ~2.4× the size of pdf-lib.
Drafts: IndexedDB via `idb@8.0.4` ISC (11,581 B min) — store document JSON + logo data URLs; `localStorage` is too
small for logos. Output: `Blob` + `<a download>`; no server.
Slugs: `invoice-generator`, `receipt-generator`, `quote-generator`, `bill-generator`, `expense-report`,
`packing-slip`, `purchase-order`, `proforma-invoice`, `credit-note`, `invoice-hours`.

### E8 — IMG: social image canvas pipeline

`<canvas>` 2D: `drawImage`, `fillText` with manual wrapping/measureText, `globalCompositeOperation` for scrims,
`clip()` for round avatars, `canvas.toBlob('image/png'|'image/jpeg'|'image/webp')`. Web fonts: `FontFace` +
`document.fonts.load('700 64px Inter')` then `await document.fonts.ready` before the first draw. Do not offer AVIF
export (encoding support is inconsistent). `Konva@10.14.0` MIT (197,225 B min) optional for draggable layers;
`html-to-image@1.11.13` MIT (20,562 B UMD) optional for DOM-template → PNG, but same-origin images only.
Platform sizes are config objects: 1080×1080, 1080×1920, 1600×900, 1500×500, 1200×627, 1584×396, 1280×720,
2560×1440, 1200×630; safe-area rectangles per platform.
Slugs: `social-image-maker`, `social-image-resizer`, `instagram-post-image`, `instagram-story-image`, `x-post-image`,
`x-header-image`, `linkedin-post-image`, `linkedin-banner-image`, `youtube-thumbnail-image`,
`youtube-banner-image`, `og-image-maker`, `profile-picture-maker`.

### E9 — WORD: number/currency words and text segmentation

`to-words@7.7.0` MIT: single-locale entry `to-words/en-IN` is ~30,663 B UMD / ~8.8 KiB gzip; full bundle
885,392 B min; supports Indian lakh/crore grouping, BigInt/string input and currency mode
(`452.36 → "Four Hundred Fifty Two Rupees And Thirty Six Paise Only"`). `number-to-words@1.2.5` MIT (53,258 B
unpacked) is English-only and has no lakh/crore, so `to-words` wins.
Segmentation: `Intl.Segmenter` for graphemes (Chrome 87 / Safari 14.1, but **Firefox 125**), so for the Firefox 114
floor fall back to `Array.from()` code points; a tiny grapheme splitter is the alternative.
Slugs: `number-to-words`, `amount-in-words`, `social-character-counter`, `thread-splitter`.

### E10 — TXT: caption/hashtag/line-break transforms

Pure string functions: normalise CRLF, preserve blank lines, strip zero-width characters, split on sentence/word
boundaries, CamelCase hashtags, dedupe case-insensitively. No library.
Slugs: `caption-formatter`, `line-break-formatter`, `hashtag-formatter`.

### E11 — RAND: secure randomness

`crypto.getRandomValues` + rejection sampling for unbiased integer ranges; Fisher–Yates shuffle for pickers; syllable
tables for names; `crypto.randomUUID` where relevant. No library.
Slugs: `random-number`, `random-color`, `random-name`, `random-picker`, `dice-roller`.

## Tools

| slug                        | verdict | engine     | key libs / APIs                                        | caveats                                                                                                    |
| --------------------------- | ------- | ---------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| unix-timestamp              | OK      | DATE       | `Date`, `Intl.DateTimeFormat`                          | JS Date range ±8.64e15 ms; label s vs ms clearly                                                           |
| aspect-ratio                | OK      | CALC       | gcd, decimal→fraction                                  | decimal input needs a rational approximation                                                               |
| scientific-calculator-pro   | OK      | CALC       | Math, BigInt, decimal.js optional                      | exact factorial/nCr via BigInt under a cap; history in memory                                              |
| unit-converter              | OK      | CALC       | static factor tables                                   | US vs imperial gallon/ton; temperature is affine                                                           |
| length-converter            | OK      | CALC       | factor table                                           | none                                                                                                       |
| weight-converter            | OK      | CALC       | factor table                                           | troy vs avoirdupois; stone/pound                                                                           |
| temperature-converter       | OK      | CALC       | affine formulas                                        | offsets, not ratios                                                                                        |
| speed-converter             | OK      | CALC       | factor table                                           | knots/mach definitions                                                                                     |
| area-converter              | OK      | CALC       | factor table                                           | acre vs hectare rounding                                                                                   |
| volume-converter            | OK      | CALC       | factor table                                           | US vs imperial fluid ounces                                                                                |
| bytes-converter             | OK      | CALC       | base-2 vs base-10 tables                               | KiB vs kB ambiguity; BigInt for huge values                                                                |
| percentage-calculator       | OK      | CALC       | arithmetic                                             | rounding policy; percent-of vs percent-change                                                              |
| percentage-change           | OK      | CALC       | arithmetic                                             | zero/negative base is undefined                                                                            |
| ratio-calculator            | OK      | CALC       | gcd, cross-multiply                                    | integer-only simplification; decimals to fractions                                                         |
| compound-interest           | OK      | CALC       | finance formulas                                       | contribution timing (start/end of period) changes result                                                   |
| cagr-calculator             | OK      | CALC       | `(end/start)^(1/years)-1`                              | negative/zero start invalid                                                                                |
| loan-calculator             | OK      | CALC       | amortisation formula                                   | display rounding vs bank rounding; fees excluded                                                           |
| emi-calculator              | OK      | CALC       | amortisation formula                                   | same as loan; tenure unit conversion                                                                       |
| discount-calculator         | OK      | CALC       | arithmetic                                             | stacked discounts are multiplicative, not additive                                                         |
| tip-calculator              | OK      | CALC       | arithmetic                                             | split remainder distribution                                                                               |
| time-calculator             | OK      | CALC       | duration arithmetic                                    | normalise >24h; no date component                                                                          |
| date-difference             | OK      | DATE       | UTC day numbers                                        | DST-safe only if computed from date parts; business days separate                                          |
| timezone-converter          | OK      | DATE       | `Intl.DateTimeFormat` timeZone                         | DST gaps/overlaps are ambiguous; show both offsets                                                         |
| dpi-calculator              | OK      | CALC       | px ÷ DPI                                               | physical print size, not screen size                                                                       |
| resolution-calculator       | OK      | CALC       | w×h, diagonal                                          | megapixels decimal vs binary                                                                               |
| scientific-calculator       | OK      | CALC       | Math, BigInt                                           | degree/radian mode; factorial cap                                                                          |
| simple-interest             | OK      | CALC       | arithmetic                                             | day-count convention (365/360) matters                                                                     |
| sip-calculator              | OK      | CALC       | annuity formula                                        | monthly vs annual compounding; step-up contributions                                                       |
| inflation-calculator        | CAVEAT  | CALC       | bundled CPI JSON                                       | static dataset must be refreshed; BLS public domain / World Bank CC BY 4.0; national average, not personal |
| savings-goal                | OK      | CALC       | log solve                                              | contributions timing and rate changes                                                                      |
| rule-of-72                  | OK      | CALC       | `72/r`                                                 | approximation; exact is `ln2/ln(1+r)`                                                                      |
| unit-price                  | OK      | CALC       | normalise units                                        | pack size units must match; per 100g/ml                                                                    |
| vat-calculator              | OK      | CALC       | arithmetic                                             | inclusive vs exclusive; round per line vs total                                                            |
| average-calculator          | OK      | CALC       | sum/count                                              | very large lists need streaming                                                                            |
| weighted-average            | OK      | CALC       | Σwx/Σw                                                 | zero total weight                                                                                          |
| prime-checker               | OK      | CALC       | BigInt, Miller–Rabin                                   | deterministic bases for 64-bit; huge inputs need BigInt                                                    |
| gcd-lcm                     | OK      | CALC       | BigInt Euclid                                          | Number lcm overflows quickly                                                                               |
| factorial-calculator        | OK      | CALC       | BigInt product tree                                    | exact but output explodes (10k! ≈ 35,660 digits); cap input                                                |
| exponent-calculator         | OK      | CALC       | Math, BigInt                                           | negative/fractional exponents; 0^0 policy                                                                  |
| logarithm-calculator        | OK      | CALC       | Math.log                                               | base change; domain errors                                                                                 |
| modulo-calculator           | OK      | CALC       | arithmetic                                             | JS `%` is remainder; true modulo differs for negatives                                                     |
| quadratic-solver            | OK      | CALC       | stable quadratic formula                               | complex roots; avoid cancellation                                                                          |
| fraction-calculator         | OK      | CALC       | BigInt rational                                        | reduce via gcd; mixed numbers                                                                              |
| split-bill                  | OK      | CALC       | arithmetic                                             | distribute remainder cents                                                                                 |
| proportion-calculator       | OK      | CALC       | cross-multiply                                         | zero denominators                                                                                          |
| mortgage-calculator         | OK      | CALC       | amortisation formula                                   | taxes/insurance excluded; rounding drift                                                                   |
| world-clock                 | OK      | DATE       | `Intl.DateTimeFormat`, `supportedValuesOf('timeZone')` | no tzdb download; static city→IANA map; some zones show GMT+5:30 instead of IST                            |
| qr-generator                | OK      | QR         | qrcode 24.8KB ESM; qr-code-styling optional            | byte capacity 2,953 chars at L; PNG data URL + SVG string                                                  |
| wifi-qr                     | OK      | QR         | QR engine + WIFI builder                               | escape `\ ; , : "`; WPA2-EAP needs extra fields                                                            |
| vcard-qr                    | OK      | QR         | QR engine + vCard 3.0                                  | vCard 3.0 best compatibility; escape newlines/commas; MECARD shorter                                       |
| qr-scanner                  | OK-WASM | QRSCAN     | zxing-wasm reader 959KB; jsQR 131KB alt                | BarcodeDetector absent Firefox + desktop Safari (Safari 17 flag; Chrome desktop only ChromeOS/macOS)       |
| barcode-generator           | OK      | BAR        | JsBarcode 66KB                                         | CODE128 auto mode subset; EAN/UPC check digit computed                                                     |
| ean-barcode                 | OK      | BAR        | JsBarcode                                              | input 12 digits, check digit appended                                                                      |
| upc-barcode                 | OK      | BAR        | JsBarcode                                              | UPC-A is EAN-13 with leading 0; 11 digits + check                                                          |
| week-number                 | OK      | DATE       | ISO 8601 algorithm                                     | week-year can differ from calendar year                                                                    |
| iso-8601-formatter          | OK      | DATE       | `toISOString`, manual RFC 2822                         | RFC 2822 is not native; format manually                                                                    |
| relative-time               | OK      | DATE       | `Intl.RelativeTimeFormat`                              | pick thresholds; future/past                                                                               |
| countdown-timer             | OK      | DATE+TIMER | absolute target, rAF                                   | background tab throttling; resume from wall clock                                                          |
| duration-calculator         | OK      | DATE       | parse HH:MM:SS                                         | ISO 8601 duration output; negative durations                                                               |
| working-days                | CAVEAT  | DATE       | own loop + holiday set                                 | holidays must be user-entered or bundled; date-holidays data is CC BY-SA 4.0                               |
| add-days                    | OK      | DATE       | date-part arithmetic                                   | DST-safe; month-end clamping                                                                               |
| random-number               | OK      | RAND       | `crypto.getRandomValues`                               | rejection sampling; uniqueness cap                                                                         |
| random-color                | OK      | RAND       | crypto random                                          | contrast/accessibility hint                                                                                |
| random-name                 | OK      | RAND       | syllable tables                                        | generate, not a real-person database                                                                       |
| random-picker               | OK      | RAND       | Fisher–Yates + crypto                                  | fair shuffle; no modulo bias                                                                               |
| dice-roller                 | OK      | RAND       | crypto random                                          | NdM±K parser; d4–d100                                                                                      |
| number-base-converter       | OK      | CALC       | BigInt `toString(2-36)`                                | arbitrary base needs custom digit map; huge values stay exact                                              |
| roman-numerals              | OK      | CALC       | subtractive algorithm                                  | 1–3999 only                                                                                                |
| number-to-words             | OK      | WORD       | to-words 7.7                                           | single-locale ~31KB; full 885KB; BigInt/string input                                                       |
| amount-in-words             | OK      | WORD       | to-words en-IN                                         | lakh/crore + "Rupees … Paise Only"; cheque wording varies by locale                                        |
| stopwatch                   | OK      | TIMER      | `performance.now()`                                    | tab throttling; format centiseconds                                                                        |
| timer                       | OK      | TIMER      | performance.now, WebAudio                              | alarm needs unlocked AudioContext; background drift                                                        |
| pomodoro-timer              | OK      | TIMER      | performance.now, WebAudio, Notifications               | notification permission optional; throttling                                                               |
| bmi-calculator              | OK      | CALC       | arithmetic                                             | adult vs child cut-offs differ                                                                             |
| calorie-calculator          | OK      | CALC       | Mifflin–St Jeor                                        | estimate only; activity multipliers vary                                                                   |
| age-calculator              | OK      | DATE       | date parts, `Intl`                                     | leap-day birthdays; time-zone of birth                                                                     |
| fuel-cost-calculator        | OK      | CALC       | arithmetic                                             | unit conversion (mpg vs L/100km)                                                                           |
| electricity-cost-calculator | OK      | CALC       | arithmetic                                             | tariff tiers/standing charges excluded                                                                     |
| pace-calculator             | OK      | CALC       | arithmetic                                             | even-pace assumption; unit conversion                                                                      |
| invoice-generator           | OK-WASM | PDFDOC     | pdf-lib + fontkit + Noto Sans; idb                     | ₹ needs embedded TTF; manual table layout; drafts in IndexedDB                                             |
| receipt-generator           | OK-WASM | PDFDOC     | pdf-lib; idb                                           | narrow paper sizes; no prices hidden                                                                       |
| quote-generator             | OK-WASM | PDFDOC     | pdf-lib; idb                                           | validity date; optional signature block                                                                    |
| bill-generator              | OK-WASM | PDFDOC     | pdf-lib; idb                                           | simple totals; tax display                                                                                 |
| expense-report              | OK-WASM | PDFDOC     | pdf-lib; idb                                           | receipt images embedded; no OCR                                                                            |
| packing-slip                | OK-WASM | PDFDOC     | pdf-lib; idb                                           | quantities only, no prices                                                                                 |
| profit-margin               | OK      | CALC       | arithmetic                                             | margin vs markup denominators                                                                              |
| markup-calculator           | OK      | CALC       | arithmetic                                             | markup on cost, not price                                                                                  |
| break-even-calculator       | OK      | CALC       | contribution margin                                    | fixed costs and unit variable cost only                                                                    |
| revenue-calculator          | OK      | CALC       | compound growth                                        | monthly vs annual compounding                                                                              |
| commission-calculator       | OK      | CALC       | tiered arithmetic                                      | base salary vs total earnings                                                                              |
| salary-calculator           | OK      | CALC       | 52-week arithmetic                                     | overtime, tax and unpaid leave excluded                                                                    |
| roi-calculator              | OK      | CALC       | `(gain-cost)/cost`                                     | annualised = `(1+ROI)^(1/years)-1`                                                                         |
| roas-calculator             | OK      | CALC       | revenue/adspend                                        | revenue, not profit                                                                                        |
| conversion-rate             | OK      | CALC       | conversions/visitors                                   | denominator definition                                                                                     |
| ctr-calculator              | OK      | CALC       | clicks/impressions                                     | impressions definition                                                                                     |
| cpm-calculator              | OK      | CALC       | cost/impressions×1000                                  | currency assumed                                                                                           |
| cpc-calculator              | OK      | CALC       | cost/clicks                                            | zero clicks                                                                                                |
| invoice-hours               | OK-WASM | PDFDOC     | pdf-lib; idb                                           | hours×rate rounding; currency                                                                              |
| purchase-order              | OK-WASM | PDFDOC     | pdf-lib; idb                                           | supplier/buyer blocks; no payment terms logic                                                              |
| proforma-invoice            | OK-WASM | PDFDOC     | pdf-lib; idb                                           | mark "PROFORMA", not a tax invoice                                                                         |
| credit-note                 | OK-WASM | PDFDOC     | pdf-lib; idb                                           | reference original invoice; negative lines                                                                 |
| freelance-rate-calculator   | OK      | CALC       | income goal ÷ billable hours                           | tax, overhead and billable ratio assumptions                                                               |
| social-image-maker          | OK      | IMG        | canvas 2D, FontFace                                    | fonts must load before draw; manual text wrap                                                              |
| social-image-resizer        | OK      | IMG        | canvas 2D                                              | cover vs contain; don't upscale beyond source                                                              |
| instagram-post-image        | OK      | IMG        | canvas 1080×1080                                       | JPEG quality; keep text inside margins                                                                     |
| instagram-story-image       | OK      | IMG        | canvas 1080×1920                                       | top/bottom safe areas for UI                                                                               |
| x-post-image                | OK      | IMG        | canvas 1600×900                                        | in-feed crop preview                                                                                       |
| x-header-image              | OK      | IMG        | canvas 1500×500                                        | avatar overlap guide                                                                                       |
| linkedin-post-image         | OK      | IMG        | canvas 1200×627                                        | feed crop                                                                                                  |
| linkedin-banner-image       | OK      | IMG        | canvas 1584×396                                        | profile photo overlap                                                                                      |
| youtube-thumbnail-image     | OK      | IMG        | canvas 1280×720                                        | must stay legible at small size                                                                            |
| youtube-banner-image        | OK      | IMG        | canvas 2560×1440                                       | TV/desktop/mobile safe area (1546×423 core)                                                                |
| og-image-maker              | OK      | IMG        | canvas 1200×630                                        | link-preview crop                                                                                          |
| profile-picture-maker       | OK      | IMG        | canvas, clip()                                         | round crop; source resolution cap                                                                          |
| social-character-counter    | CAVEAT  | WORD       | static limits + Intl.Segmenter                         | platform limits change; X weighted count; Segmenter needs Firefox 125+                                     |
| caption-formatter           | OK      | TXT        | string ops                                             | preserve intentional line breaks                                                                           |
| line-break-formatter        | OK      | TXT        | string ops                                             | normalise CRLF; strip zero-width chars                                                                     |
| hashtag-formatter           | OK      | TXT        | string ops                                             | strip punctuation; dedupe case-insensitively                                                               |
| thread-splitter             | CAVEAT  | WORD+TXT   | grapheme split, weighted length                        | Intl.Segmenter Firefox 125+; fallback counts code points                                                   |

## Licences

All recommended libraries are permissive. **No GPL/AGPL/LGPL.** One dataset is share-alike (flagged).

| Library / data           | Version | Licence                  | Size notes                                                          |
| ------------------------ | ------- | ------------------------ | ------------------------------------------------------------------- |
| qrcode                   | 1.5.4   | MIT                      | 24,763 B bundled ESM                                                |
| qr-code-styling          | 1.9.2   | MIT                      | 48,174 B lib / 70,409 B ESM                                         |
| qrcode-generator         | 2.0.4   | MIT                      | ~57 KB UMD entry (measured 1.4.x)                                   |
| jsqr                     | 1.4.0   | Apache-2.0               | 130,594 B min (QR only)                                             |
| zxing-wasm               | 3.1.9   | MIT                      | reader WASM 958,792 B; full 1,442,702 B                             |
| barcode-detector         | 3.2.6   | MIT                      | 295,942 B unpacked; wraps zxing-wasm                                |
| @zxing/browser           | 0.2.1   | MIT                      | 441,121 B UMD min (bundles @zxing/library)                          |
| @zxing/library           | 0.23.0  | Apache-2.0               | 11,863,492 B unpacked                                               |
| qr-scanner               | 1.4.2   | MIT                      | 16,082 B UMD + 43,994 B worker                                      |
| jsbarcode                | 3.12.3  | MIT                      | 66,420 B all-formats min                                            |
| bwip-js                  | 4.11.4  | MIT                      | 1,112,458 B min                                                     |
| pdf-lib                  | 1.17.1  | MIT                      | 525,099 B min                                                       |
| @pdf-lib/fontkit         | 1.1.1   | MIT                      | 758,440 B UMD min                                                   |
| jspdf                    | 4.2.1   | MIT                      | 420,165 B UMD min                                                   |
| jspdf-autotable          | 5.0.9   | MIT                      | 35,569 B min                                                        |
| @react-pdf/renderer      | 4.9.2   | MIT                      | 1,250,719 B min / 457,475 B gzip                                    |
| idb                      | 8.0.4   | ISC                      | 11,581 B min                                                        |
| idb-keyval               | 6.3.0   | Apache-2.0               | 55,849 B unpacked (alternative)                                     |
| to-words                 | 7.7.0   | MIT                      | en-IN UMD 30,663 B; full 885,392 B                                  |
| number-to-words          | 1.2.5   | MIT                      | 53,258 B (no lakh/crore)                                            |
| written-number           | 0.11.1  | MIT                      | 214,610 B (alternative)                                             |
| decimal.js               | 10.6.0  | MIT                      | 284,347 B (optional exact decimals)                                 |
| @js-temporal/polyfill    | 0.5.1   | ISC                      | 242,064 B UMD (optional)                                            |
| konva                    | 10.14.0 | MIT                      | 197,225 B min (optional)                                            |
| html-to-image            | 1.11.13 | MIT                      | 20,562 B UMD (optional)                                             |
| fabric                   | 7.4.0   | MIT                      | 22,222,881 B unpacked (heavy; not recommended)                      |
| satori                   | 0.65.0  | MPL-2.0                  | 27,680,607 B unpacked (server/edge-oriented; not needed)            |
| @resvg/resvg-wasm        | 2.6.2   | MPL-2.0                  | 2,526,600 B unpacked (only with satori)                             |
| date-fns                 | 4.4.0   | MIT                      | 10,902,084 B unpacked (tree-shake)                                  |
| date-holidays            | 4.0.1   | **ISC AND CC-BY-SA-4.0** | code ISC; `holidays.yaml` data CC BY-SA 4.0 — **share-alike, flag** |
| @18f/us-federal-holidays | 4.0.0   | CC0-1.0                  | 29,468 B; US only                                                   |
| @holiday-jp/holiday_jp   | 2.5.2   | MIT                      | 1,432,800 B; Japan only                                             |
| Nager.Date holiday data  | —       | MIT                      | JSON via API repo; bundle at build time                             |
| Noto Sans (font)         | —       | OFL-1.1                  | TTF; contains U+20B9 ₹; subset when embedding                       |

## Sources

- npm metadata (version, licence, unpacked size) via `npm view` for every package above.
- jsDelivr file listings and CDN byte counts: <https://data.jsdelivr.com/v1/package/npm/zxing-wasm@3.1.9/flat>, <https://data.jsdelivr.com/v1/package/npm/@zxing/browser@0.2.1/flat>, <https://data.jsdelivr.com/v1/package/npm/qr-scanner@1.4.2/flat>, <https://data.jsdelivr.com/v1/package/npm/to-words@7.7.0/flat>
- MDN `BarcodeDetector` (limited availability): <https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector>
- MDN browser-compat-data `BarcodeDetector` (Firefox false; Safari 17 flag; Chrome desktop partial): <https://github.com/mdn/browser-compat-data/blob/main/api/BarcodeDetector.json>
- MDN `Intl.supportedValuesOf` (Baseline since March 2022): <https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Intl/supportedValuesOf>
- MDN BCD `Intl.DateTimeFormat` `shortOffset`/`longOffset` (Chrome 95, Firefox 91, Safari 15.4): <https://github.com/mdn/browser-compat-data/blob/main/javascript/builtins/Intl/DateTimeFormat.json>
- MDN BCD `Intl.Segmenter` (Firefox 125): <https://github.com/mdn/browser-compat-data/blob/main/javascript/builtins/Intl/Segmenter.json>
- ZXing Barcode Contents (Wi-Fi `WIFI:` format, vCard 3.0, escaping): <https://github.com/zxing/zxing/wiki/Barcode-Contents>
- node-qrcode README (`toCanvas`, `toDataURL` PNG/JPEG/WebP, `toString` SVG): <https://github.com/soldair/node-qrcode>
- pdf-lib API `embedFont` / `registerFontkit`: <https://pdf-lib.js.org/docs/api/classes/pdfdocument>
- jsPDF README, Unicode section (standard 14 fonts ASCII-only; custom TTF via `addFileToVFS`/`addFont`): <https://github.com/parallax/jsPDF>
- to-words README (Indian lakh/crore, currency, single-locale ~8.8 KiB gzip): <https://github.com/mastermunj/to-words>
- date-holidays licence (data CC BY-SA 4.0, code ISC): <https://github.com/commenthol/date-holidays/blob/master/LICENSE>
- Nager.Date MIT licence: <https://github.com/nager/Nager.Date/blob/master/LICENSE>
- BLS copyright information (BLS published material is public domain): <https://www.bls.gov/opub/copyright-information.htm>
- World Bank Data Catalog public licences (CC BY 4.0 for open data): <https://datacatalog.worldbank.org/public-licenses>
- World Bank terms of use for datasets: <https://www.worldbank.org/en/about/legal/terms-of-use-for-datasets>
- Cloudflare Workers Static Assets limits (25 MiB/file, 20,000 files): <https://developers.cloudflare.com/workers/static-assets/>
- Google Fonts / Noto Sans licence (SIL OFL 1.1): <https://fonts.google.com/noto/specimen/Noto+Sans>
