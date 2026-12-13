// Copies the runtime payloads of the heavy engines (wasm binaries, workers, OCR language data)
// from node_modules into public/vendor/, so the site serves them from its own origin instead of
// a CDN. Beside each engine folder it places the package's own licence file and a short
// SOURCE.txt. public/vendor/ is gitignored; vendor-manifest.json (committed) records the size and
// SHA-256 of every placed file, and the script refuses to copy when node_modules no longer matches
// that manifest.
//
//   node scripts/copy-vendor.mjs            verify node_modules against the manifest, then sync
//   node scripts/copy-vendor.mjs --update   rewrite the manifest after an intentional upgrade
//
// To add a payload: append an ASSETS entry, run `bun run vendor:update`, commit
// vendor-manifest.json, and expose the URL in src/lib/vendor/urls.ts.
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "vendor");
export const MANIFEST_FILE = path.join(ROOT, "vendor-manifest.json");
/** Name of the manifest copy served next to the engines. */
const SERVED_MANIFEST = "manifest.json";
/** Cloudflare Workers static-asset limit per file (wrangler.jsonc, Free plan). */
const MAX_FILE_BYTES = 25 * 1024 * 1024;

/**
 * from: path inside the installed package (a file or a directory).
 * to:   path under public/vendor/.
 */
export const ASSETS = [
  // pdf.js: parser worker, CJK character maps, the 14 standard fonts, image decoders, ICC profiles.
  { pkg: "pdfjs-dist", from: "build/pdf.worker.min.mjs", to: "pdfjs/pdf.worker.min.mjs" },
  { pkg: "pdfjs-dist", from: "cmaps", to: "pdfjs/cmaps" },
  { pkg: "pdfjs-dist", from: "standard_fonts", to: "pdfjs/standard_fonts" },
  { pkg: "pdfjs-dist", from: "wasm", to: "pdfjs/wasm" },
  { pkg: "pdfjs-dist", from: "iccs", to: "pdfjs/iccs" },

  // qpdf: the program and the Emscripten script that starts it. The site's own worker loads the
  // script from here (src/lib/vendor/qpdf.worker.ts, ported with the PDF tools).
  { pkg: "@neslinesli93/qpdf-wasm", from: "dist/qpdf.js", to: "qpdf/qpdf.js" },
  { pkg: "@neslinesli93/qpdf-wasm", from: "dist/qpdf.wasm", to: "qpdf/qpdf.wasm" },

  // LAME (LGPL), the MP3 encoder: the one WebAssembly file, unmodified. The package's scripts
  // carry the same binary inline and are never served or imported; a worker loads this file by URL.
  { pkg: "wasm-media-encoders", from: "wasm/mp3.wasm", to: "mp3/mp3.wasm" },

  // libheif with libde265 (LGPL), the HEIF decoder: the wasm and the Emscripten script that starts
  // it, both unmodified, loaded by URL by a worker. Decoding only; no HEVC encoder is compiled in.
  { pkg: "libheif-js", from: "libheif-wasm/libheif.js", to: "heif/libheif.js" },
  { pkg: "libheif-js", from: "libheif-wasm/libheif.wasm", to: "heif/libheif.wasm" },

  // tesseract.js: worker, the LSTM cores (the worker picks relaxed SIMD, SIMD, or plain), English data.
  { pkg: "tesseract.js", from: "dist/worker.min.js", to: "tesseract/worker.min.js" },
  {
    pkg: "tesseract.js-core",
    from: "tesseract-core-lstm.wasm.js",
    to: "tesseract/core/tesseract-core-lstm.wasm.js",
  },
  {
    pkg: "tesseract.js-core",
    from: "tesseract-core-simd-lstm.wasm.js",
    to: "tesseract/core/tesseract-core-simd-lstm.wasm.js",
  },
  {
    pkg: "tesseract.js-core",
    from: "tesseract-core-relaxedsimd-lstm.wasm.js",
    to: "tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js",
  },
  {
    pkg: "@tesseract.js-data/eng",
    from: "4.0.0_best_int/eng.traineddata.gz",
    to: "tesseract/lang/eng.traineddata.gz",
  },
];

/** A problem the person running the script can act on; printed without a stack. */
export class VendorError extends Error {}

/** Directory of an installed dependency. */
export function packageDir(name) {
  return path.join(ROOT, "node_modules", ...name.split("/"));
}

function readPackage(name) {
  return JSON.parse(readFileSync(path.join(packageDir(name), "package.json"), "utf8"));
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Every file under `dir`, as sorted forward-slash paths relative to it. */
function walkFiles(dir, prefix = "") {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    // statSync follows links, which is how some package managers lay packages out.
    if (statSync(full).isDirectory()) files.push(...walkFiles(full, relative));
    else files.push(relative);
  }
  return files.toSorted((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * A licence file without an extension (LICENSE, COPYING, NOTICE, LICENSE_FOXIT) would be offered by
 * a static host as a download; serve it with ".txt" appended. Nothing loads these by name at runtime.
 */
export function servedName(relativePath) {
  const base = relativePath.split("/").pop() ?? "";
  const isNotice = /^(licen[cs]e|copying|notice|patents)/i.test(base);
  return isNotice && !base.includes(".") ? `${relativePath}.txt` : relativePath;
}

// Licence, notice and patent files in a package's top folder. Code and source-map files that happen
// to share a name are excluded; the plural forms and collected third-party notices are included.
const NOTICE_FILE =
  /^(?!.*\.(?:[cm]?[jt]sx?|json|map)$)(?:(?:licen[cs]es?|copying|notices?|copyright|copyrightnotice|unlicen[cs]e|patents)(?:[-_.].*)?|.*[-_.]licen[cs]es?(?:\.[a-z]+)?|third[-_]?party[-_]?(?:notices?|licen[cs]es?)(?:[-_.].*)?)$/i;

/** Licence/COPYING-style names sort before NOTICE/PATENTS and other notice files. */
const noticeRank = (name) => (/^(licen[cs]e|copying|unlicen)/i.test(name) ? 0 : 1);

/** Notice files in a package's top folder, the licence itself first, then name order. */
function findNoticeFiles(dir) {
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && NOTICE_FILE.test(entry.name))
    .map((entry) => entry.name)
    .toSorted((a, b) => noticeRank(a) - noticeRank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** Longest common directory prefix (as path segments) of a package's output file paths. */
function commonDir(tos) {
  const dirs = tos.map((to) => to.split("/").slice(0, -1));
  let common = dirs[0] ?? [];
  for (const segments of dirs.slice(1)) {
    let i = 0;
    while (i < common.length && i < segments.length && common[i] === segments[i]) i += 1;
    common = common.slice(0, i);
  }
  return common.join("/");
}

/** The short SOURCE.txt placed in a package's served folder: facts only. */
function sourceNotice(pkg, version) {
  const heading = `${pkg} ${version}`;
  return [
    heading,
    "=".repeat(heading.length),
    "",
    `The files in this folder are copied unchanged from the npm package ${pkg},`,
    `version ${version}. /vendor/${SERVED_MANIFEST} lists the size and SHA-256 of each file.`,
    "",
  ].join("\n");
}

/**
 * Everything that belongs in public/vendor/, as `{ to, from, read }` sorted by `to`. `from` says
 * where the bytes come from ("<pkg>@<version>/<file>" or "generated"); nothing large is read until
 * `read()` is called.
 */
function buildPlan() {
  const versions = new Map();
  const versionOf = (pkg) => {
    if (!versions.has(pkg)) versions.set(pkg, readPackage(pkg).version);
    return versions.get(pkg);
  };

  const planned = new Map();
  const add = (to, from, read) => {
    if (planned.has(to)) throw new VendorError(`Two sources would be written to ${to}.`);
    planned.set(to, { to, from, read });
  };
  const addFile = (to, from, file) => add(to, from, () => readFileSync(file));

  // 1. The engine payloads.
  const assetEntries = [];
  for (const asset of ASSETS) {
    const source = path.join(packageDir(asset.pkg), asset.from);
    if (!existsSync(source)) {
      throw new VendorError(
        `${asset.pkg}/${asset.from} not found in node_modules. Was the package upgraded? Run bun install and try again.`,
      );
    }
    const version = versionOf(asset.pkg);
    const origin = `${asset.pkg}@${version}/${asset.from}`;
    if (statSync(source).isDirectory()) {
      for (const relative of walkFiles(source)) {
        const to = `${asset.to}/${servedName(relative)}`;
        addFile(to, `${origin}/${relative}`, path.join(source, relative));
        assetEntries.push({ pkg: asset.pkg, to });
      }
    } else {
      addFile(asset.to, origin, source);
      assetEntries.push({ pkg: asset.pkg, to: asset.to });
    }
  }

  // 2. Beside each package's served folder: its licence file(s) and SOURCE.txt.
  const byPkg = new Map();
  for (const entry of assetEntries) {
    if (!byPkg.has(entry.pkg)) byPkg.set(entry.pkg, []);
    byPkg.get(entry.pkg).push(entry.to);
  }

  for (const [pkg, tos] of byPkg) {
    const version = versionOf(pkg);
    const servedDir = commonDir(tos);
    const dir = packageDir(pkg);

    const notices = findNoticeFiles(dir);
    if (notices.length > 0) {
      const [primary, ...others] = notices;
      // Whatever the licence file is called upstream, it is served as LICENSE.txt in our folder.
      addFile(`${servedDir}/LICENSE.txt`, `${pkg}@${version}/${primary}`, path.join(dir, primary));
      for (const other of others) {
        addFile(
          `${servedDir}/${servedName(other)}`,
          `${pkg}@${version}/${other}`,
          path.join(dir, other),
        );
      }
    }

    add(`${servedDir}/SOURCE.txt`, "generated", () => Buffer.from(sourceNotice(pkg, version)));
  }

  // Plain code-unit order: the same on every machine, whatever its locale.
  return [...planned.values()].toSorted((a, b) => (a.to < b.to ? -1 : a.to > b.to ? 1 : 0));
}

/** Reads every planned file: adds `bytes`, `size` and `sha256`, enforcing the per-file limit. */
function loadPlan(plan) {
  return plan.map((entry) => {
    const bytes = entry.read();
    if (bytes.length > MAX_FILE_BYTES) {
      throw new VendorError(
        `${entry.to} is ${(bytes.length / 1048576).toFixed(1)} MiB, over the 25 MiB Cloudflare static-asset limit.`,
      );
    }
    return { to: entry.to, from: entry.from, bytes, size: bytes.length, sha256: sha256(bytes) };
  });
}

function buildManifest(files) {
  return {
    about:
      "Every file served under /vendor/: size in bytes, SHA-256, and where it came from. Written by scripts/copy-vendor.mjs; do not edit by hand.",
    files: Object.fromEntries(
      files.map((file) => [file.to, { size: file.size, sha256: file.sha256, from: file.from }]),
    ),
  };
}

/** Pretty-printed JSON, formatted like the rest of the repo so `vp check` stays clean. */
function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

function readCommittedManifest() {
  if (!existsSync(MANIFEST_FILE)) return { files: {} };
  return { files: JSON.parse(readFileSync(MANIFEST_FILE, "utf8")).files ?? {} };
}

/** Paths that differ between the committed manifest and the one node_modules produces now. */
function diffManifests(committed, current) {
  const added = [];
  const changed = [];
  for (const [file, entry] of Object.entries(current.files)) {
    const before = committed.files[file];
    if (!before) added.push(file);
    else if (
      before.sha256 !== entry.sha256 ||
      before.size !== entry.size ||
      before.from !== entry.from
    ) {
      changed.push(file);
    }
  }
  const removed = Object.keys(committed.files).filter((file) => !(file in current.files));
  return {
    added,
    changed,
    removed,
    same: added.length + changed.length + removed.length === 0,
  };
}

function driftMessage(diff) {
  const rows = [
    ...diff.changed.map((file) => `  changed  ${file}`),
    ...diff.added.map((file) => `  added    ${file}`),
    ...diff.removed.map((file) => `  removed  ${file}`),
  ];
  const shown = rows.slice(0, 20);
  if (rows.length > shown.length) shown.push(`  ... and ${rows.length - shown.length} more`);
  return [
    "node_modules does not match vendor-manifest.json:",
    "",
    ...shown,
    "",
    "If you upgraded or added an engine on purpose, run:",
    "  bun run vendor:update",
    "then commit the rewritten vendor-manifest.json.",
    "",
    "If you changed no dependency, the installed packages are not what was reviewed; reinstall",
    "with `bun install` (or `vp install --frozen-lockfile`) and try again.",
  ].join("\n");
}

/** Deletes empty folders under `dir`, deepest first, so a removed engine leaves no empty dirs. */
function removeEmptyFolders(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const folder = path.join(dir, entry.name);
    removeEmptyFolders(folder);
    if (readdirSync(folder).length === 0) rmSync(folder, { recursive: true });
  }
}

/** Makes `outDir` hold exactly the planned files plus the served manifest copy. */
function syncVendor(files, manifestText, outDir = OUT) {
  let written = 0;
  const wanted = new Map(files.map((file) => [file.to, file.bytes]));
  wanted.set(SERVED_MANIFEST, Buffer.from(manifestText));

  for (const [relative, bytes] of wanted) {
    const target = path.join(outDir, ...relative.split("/"));
    if (existsSync(target) && statSync(target).isFile()) {
      if (sha256(readFileSync(target)) === sha256(bytes)) continue;
    } else {
      // A folder where a file belongs, left by an older layout.
      rmSync(target, { recursive: true, force: true });
    }
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    written += 1;
  }

  let removed = 0;
  if (existsSync(outDir)) {
    for (const relative of walkFiles(outDir)) {
      if (wanted.has(relative)) continue;
      rmSync(path.join(outDir, ...relative.split("/")));
      removed += 1;
    }
    removeEmptyFolders(outDir);
  }
  return { written, removed };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const update = args.has("--update");

  const plan = buildPlan();
  const files = loadPlan(plan);
  const manifest = buildManifest(files);
  const manifestText = serializeManifest(manifest);

  const diff = diffManifests(readCommittedManifest(), manifest);
  if (!diff.same) {
    if (!update) throw new VendorError(driftMessage(diff));
    writeFileSync(MANIFEST_FILE, manifestText);
    console.log(
      `vendor: vendor-manifest.json updated (${diff.changed.length} changed, ${diff.added.length} added, ${diff.removed.length} removed). Commit it.`,
    );
  }

  const { written, removed } = syncVendor(files, manifestText);
  const megabytes = (files.reduce((sum, file) => sum + file.size, 0) / 1_048_576).toFixed(1);
  const changes = [written ? `${written} written` : "", removed ? `${removed} removed` : ""]
    .filter(Boolean)
    .join(", ");
  console.log(
    `vendor: ${files.length} files (${megabytes} MiB) in public/vendor match vendor-manifest.json${changes ? `; ${changes}` : ""}`,
  );
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  try {
    main();
  } catch (error) {
    if (!(error instanceof VendorError)) throw error;
    console.error(`vendor: ${error.message}`);
    process.exit(1);
  }
}
