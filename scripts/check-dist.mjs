// Fails when a built page or script references an asset that is not in dist/client. An antivirus
// that quarantines a chunk mid-build leaves exactly this behind, and a deploy would ship it.
//
//   node scripts/check-dist.mjs
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const CLIENT = fileURLToPath(new URL("../dist/client", import.meta.url));
const VENDOR_MANIFEST = fileURLToPath(new URL("../vendor-manifest.json", import.meta.url));
const ASSET_REF = /\/?assets\/[\w.-]+\.(?:js|css|wasm|woff2?)/g;

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

if (!existsSync(CLIENT)) {
  console.error("No dist/client: run `bun run build` first.");
  process.exit(1);
}

const files = walk(CLIENT);
const pages = files.filter((file) => file.endsWith(".html"));
const scripts = files.filter((file) => /\.(?:js|css)$/.test(file));
const missing = new Map();
for (const file of [...pages, ...scripts]) {
  for (const match of readFileSync(file, "utf8").matchAll(ASSET_REF)) {
    const ref = match[0].replace(/^\//, "");
    if (existsSync(path.join(CLIENT, ref))) continue;
    missing.set(ref, path.relative(CLIENT, file));
  }
}

const required = ["index.html", "404.html", "sitemap.xml", "robots.txt"];
for (const name of required) {
  if (!existsSync(path.join(CLIENT, name))) missing.set(name, "(required)");
}

// Engine payloads come from public/vendor/, which only `bun run build` fills (scripts/copy-vendor.mjs).
const vendor = JSON.parse(readFileSync(VENDOR_MANIFEST, "utf8")).files;
for (const [name, { size }] of Object.entries(vendor)) {
  const file = path.join(CLIENT, "vendor", name);
  if (!existsSync(file) || statSync(file).size !== size) {
    missing.set(`vendor/${name}`, "(vendor-manifest.json)");
  }
}

// Every tool page must prerender its own copy: a closed <details> still carries its answer, and
// search engines read the how-it-works steps and the FAQ from the HTML, not from hydration.
const COPY = fileURLToPath(new URL("../src/catalog/kit-copy.json", import.meta.url));
const escapeHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#x27;");
const copy = JSON.parse(readFileSync(COPY, "utf8"));
let copyChecked = 0;
for (const [slug, tool] of Object.entries(copy)) {
  const file = path.join(CLIENT, "tools", slug, "index.html");
  if (!existsSync(file)) {
    missing.set(`tools/${slug}/index.html`, "(kit-copy.json)");
    continue;
  }
  const html = readFileSync(file, "utf8");
  const texts = [...tool.howItWorks, ...tool.faq.flatMap((item) => [item.q, item.a])];
  for (const text of texts) {
    if (!html.includes(escapeHtml(text))) {
      missing.set(`"${text.slice(0, 50)}…"`, `tools/${slug}/index.html`);
    }
  }
  copyChecked += 1;
}

if (missing.size > 0) {
  console.error(`dist/client is incomplete (${missing.size} missing):`);
  for (const [ref, from] of missing) console.error(`  ${ref}  ← ${from}`);
  process.exit(1);
}
console.log(
  `dist/client is complete: ${pages.length} pages, ${scripts.length} scripts and styles, ${Object.keys(vendor).length} vendor files; ${copyChecked} tool pages carry their steps and FAQ.`,
);
