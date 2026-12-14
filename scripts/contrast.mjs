// Computes WCAG contrast for the OKLCH tokens in `src/styles.css` (OKLCH -> linear sRGB -> WCAG).
// Text tokens must reach 4.5:1 on both the panel and the canvas; control edges and the focus ring
// 3:1. Run with `node scripts/contrast.mjs`; exits 1 on a failing pair.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src", "styles.css"), "utf8");

const TEXT_TOKENS = [
  "foreground",
  "muted-foreground",
  "primary",
  "secondary-foreground",
  "card-foreground",
  "popover-foreground",
  "destructive",
  "success",
];
const SURFACES = ["background", "canvas"];
const CONTROL_TOKENS = ["input", "ring"];
// Text that sits on a filled or tinted surface rather than on the page.
const ON_FILL = [
  ["primary-foreground", "primary"],
  ["accent-foreground", "accent"],
  ["success-foreground", "success"],
  ["destructive-foreground", "destructive"],
  ["muted-foreground", "muted"],
  ["foreground", "sel"],
];

function block(selector) {
  const match = new RegExp(`(?:^|\\n)${selector}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(css);
  if (!match) throw new Error(`Missing ${selector} block in src/styles.css`);
  return match[1];
}

function declarations(source) {
  const map = new Map();
  for (const match of source.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    map.set(match[1], match[2].trim());
  }
  return map;
}

function resolve(name, map) {
  const value = map.get(name);
  if (!value) throw new Error(`Missing --${name}`);
  const reference = /^var\(--([a-z0-9-]+)\)$/.exec(value);
  return reference ? resolve(reference[1], map) : value;
}

function oklch(value) {
  const match = /^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/.exec(value);
  if (!match) throw new Error(`Not an OKLCH value: ${value}`);
  return { l: Number(match[1]), c: Number(match[2]), h: Number(match[3]) };
}

function luminance(value) {
  const { l, c, h } = oklch(value);
  const radians = (h * Math.PI) / 180;
  const a = c * Math.cos(radians);
  const b = c * Math.sin(radians);
  const lms = [
    (l + 0.3963377774 * a + 0.2158037573 * b) ** 3,
    (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    (l - 0.0894841775 * a - 1.291485548 * b) ** 3,
  ];
  const [red, green, blue] = [
    4.0767416621 * lms[0] - 3.3077115913 * lms[1] + 0.2309699292 * lms[2],
    -1.2684380046 * lms[0] + 2.6097574011 * lms[1] - 0.3413193965 * lms[2],
    -0.0041960863 * lms[0] - 0.7034186147 * lms[1] + 1.707614701 * lms[2],
  ].map((channel) => Math.min(1, Math.max(0, channel)));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function ratio(foreground, background) {
  const lighter = Math.max(foreground, background);
  const darker = Math.min(foreground, background);
  return (lighter + 0.05) / (darker + 0.05);
}

const rows = [];
for (const [theme, selector] of [
  ["light", ":root"],
  ["dark", ".dark"],
]) {
  const map = declarations(block(selector));
  const value = (name) => luminance(resolve(name, map));
  const checks = [
    ...TEXT_TOKENS.flatMap((token) => SURFACES.map((surface) => [token, surface, 4.5])),
    ...CONTROL_TOKENS.map((token) => [token, "background", 3]),
    ...ON_FILL.map(([token, fill]) => [token, fill, 4.5]),
  ];
  for (const [token, surface, minimum] of checks) {
    const measured = ratio(value(token), value(surface));
    rows.push({ theme, pair: `${token} on ${surface}`, measured, minimum });
  }
}

let failed = 0;
const header = ["theme", "pair", "ratio", "min", "result"];
console.log(header.join("\t"));
for (const row of rows) {
  const pass = row.measured >= row.minimum;
  if (!pass) failed += 1;
  console.log(
    [
      row.theme,
      row.pair,
      row.measured.toFixed(2),
      row.minimum.toFixed(1),
      pass ? "pass" : "FAIL",
    ].join("\t"),
  );
}
if (failed > 0) {
  console.error(`\n${failed} contrast pair(s) below the required ratio.`);
  process.exit(1);
}
