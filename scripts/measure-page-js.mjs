// Measures the shared JS a prerendered page ships: every `/assets/*.js` the HTML references,
// gzipped exactly as Cloudflare would serve it. Usage:
//   node scripts/measure-page-js.mjs tools/word-counter [--max-bytes=128000]

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const root = process.cwd();
const args = process.argv.slice(2);
let page = "";
let maxBytes = Number.POSITIVE_INFINITY;

for (let index = 0; index < args.length; index += 1) {
  const arg = args[index];
  if (arg.startsWith("--max-bytes=")) {
    maxBytes = Number(arg.slice("--max-bytes=".length));
  } else if (arg === "--max-bytes") {
    index += 1;
    maxBytes = Number(args[index]);
  } else if (!arg.startsWith("--")) {
    page = arg;
  }
}

if (Number.isNaN(maxBytes) || maxBytes <= 0) {
  console.error("--max-bytes must be a positive number of bytes");
  process.exit(1);
}

const relative = page.replaceAll(/^\/+|\/+$/g, "");
const directory = join(root, "dist", "client", relative);
const htmlPath = join(directory, "index.html");

let html;
try {
  html = readFileSync(htmlPath, "utf8");
} catch {
  console.error(`No prerendered page at ${htmlPath} — run \`bun run build\` first.`);
  process.exit(1);
}

const assets = new Set();
for (const match of html.matchAll(/["'](\/assets\/[^"']+\.js)["']/g)) {
  const asset = match[1];
  if (asset !== undefined) assets.add(asset);
}

if (assets.size === 0) {
  console.error(`No /assets/*.js references found in ${htmlPath}`);
  process.exit(1);
}

const files = [...assets]
  .map((asset) => ({
    name: asset.slice("/assets/".length),
    bytes: gzipSync(readFileSync(join(root, "dist", "client", asset))).length,
  }))
  .toSorted((left, right) => left.name.localeCompare(right.name));

const width = Math.max(...files.map((file) => file.name.length));
const total = files.reduce((sum, file) => sum + file.bytes, 0);

for (const file of files) {
  console.log(`${file.name.padEnd(width)}  ${String(file.bytes).padStart(8)} B`);
}
console.log(
  `${"total".padEnd(width)}  ${String(total).padStart(8)} B = ${(total / 1000).toFixed(2)} KB = ${(total / 1024).toFixed(2)} KiB`,
);

if (total > maxBytes) {
  console.error(`Over budget: ${total} B > --max-bytes=${maxBytes}`);
  process.exit(1);
}
