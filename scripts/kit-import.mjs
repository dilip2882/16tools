#!/usr/bin/env node
// Copies OpenJellyKit tools (MIT, see THIRD_PARTY_NOTICES.md) into src/, byte for byte, with
// every shared module they import: engines, lib, shells, ui, strings. Files keep their upstream
// paths so a later upstream change can be diffed and re-imported with this same command.
//
// Usage: node scripts/kit-import.mjs <category|category/slug>... [--from <openjellykit root>] [--dry] [--overwrite]
// Prints the bare packages the imported code needs; the coordinator installs them.
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const fromIndex = args.indexOf("--from");
const UPSTREAM = path.resolve(
  fromIndex === -1 ? path.join(ROOT, ".internal/reference/openjellykit") : args[fromIndex + 1],
);
const dry = args.includes("--dry");
// A file that exists and differs from upstream carries our fix; keep it unless asked.
const overwrite = args.includes("--overwrite");
const targets = args.filter((arg, index) => !arg.startsWith("--") && args[index - 1] !== "--from");

const UPSTREAM_SRC = path.join(UPSTREAM, "src");
/** Upstream folders that are Next.js page shell, telemetry or generated output: never imported. */
const EXCLUDED_ROOTS = new Set(["app", "site", "generated", "sw"]);
/** Browser tests run against upstream's Playwright setup, which we do not use. */
const EXCLUDED_FILE = /\.e2e\.tsx?$/;
const EXTENSIONS = ["", ".ts", ".tsx", "/index.ts", "/index.tsx", ".js", ".mjs", ".json", ".css"];
const IMPORT =
  /(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)|import\s+['"]([^'"]+)['"]|new URL\(\s*['"]([^'"]+)['"]\s*,\s*import\.meta\.url/g;

if (targets.length === 0) {
  console.error("Name at least one category or category/slug.");
  process.exit(1);
}

const files = new Set();
const packages = new Set();
const problems = [];

function resolveLocal(from, specifier) {
  let base;
  if (specifier.startsWith("@/")) base = path.join(UPSTREAM_SRC, specifier.slice(2));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return undefined;
  for (const extension of EXTENSIONS) {
    const candidate = base + extension;
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  return null;
}

function packageName(specifier) {
  const parts = specifier.split("/");
  return specifier.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function visit(file) {
  if (files.has(file) || EXCLUDED_FILE.test(file)) return;
  const top = path.relative(UPSTREAM_SRC, file).split(path.sep)[0];
  if (EXCLUDED_ROOTS.has(top)) {
    problems.push(`imports excluded upstream module ${path.relative(UPSTREAM_SRC, file)}`);
    return;
  }
  files.add(file);
  if (!/\.(tsx?|mjs|js)$/.test(file)) return;
  const text = readFileSync(file, "utf8");
  for (const match of text.matchAll(IMPORT)) {
    const specifier = match[1] ?? match[2] ?? match[3] ?? match[4];
    if (!specifier) continue;
    const local = resolveLocal(file, specifier);
    if (local === undefined) {
      if (!specifier.startsWith("node:") && !specifier.startsWith("@e2e/")) {
        packages.add(packageName(specifier));
      }
    } else if (local === null) {
      // Doc comments in lib/worker.ts show example paths; anything else is a real gap.
      if (!file.endsWith(path.join("lib", "worker.ts"))) {
        problems.push(`cannot resolve ${specifier} from ${path.relative(UPSTREAM_SRC, file)}`);
      }
    } else {
      visit(local);
    }
  }
}

/** `preset: { of: 'image/image-splitter', … }`: a preset runs a host tool, maybe in another category. */
const PRESET_HOST = /preset:\s*\{\s*of:\s*'([\w-]+\/[\w-]+)'/;
const visitedFolders = new Set();

function visitFolder(folder) {
  if (visitedFolders.has(folder)) return;
  visitedFolders.add(folder);
  for (const entry of readdirSync(folder)) {
    const full = path.join(folder, entry);
    if (statSync(full).isDirectory()) visitFolder(full);
    else if (/\.(tsx?|json|css)$/.test(entry)) visit(full);
    if (entry === "meta.ts") {
      const host = PRESET_HOST.exec(readFileSync(full, "utf8"))?.[1];
      const hostFolder = host === undefined ? undefined : path.join(UPSTREAM_SRC, "tools", host);
      if (hostFolder !== undefined && existsSync(hostFolder)) visitFolder(hostFolder);
    }
  }
}

for (const target of targets) {
  const folder = path.join(UPSTREAM_SRC, "tools", target);
  if (!existsSync(folder)) {
    console.error(`No upstream folder src/tools/${target}`);
    process.exit(1);
  }
  visitFolder(folder);
}
// What every tool page needs even when no tool in the batch imports it directly.
for (const shared of ["shells/index.ts", "ui/index.ts", "ui/tool-runtime.tsx", "lib/tool.ts"]) {
  const file = path.join(UPSTREAM_SRC, shared);
  if (existsSync(file)) visit(file);
}
// Ambient declarations (`*.d.ts`) are never imported, so the walk above misses them: take every
// one that sits in a folder the closure reaches.
for (const folder of new Set([...files].map((file) => path.dirname(file)))) {
  for (const name of readdirSync(folder)) {
    if (name.endsWith(".d.ts")) files.add(path.join(folder, name));
  }
}

const textOf = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const sameText = (left, right) => textOf(left) === textOf(right);

let copied = 0;
const kept = [];
for (const file of [...files].toSorted((a, b) => a.localeCompare(b))) {
  const relative = path.relative(UPSTREAM_SRC, file);
  const target = path.join(ROOT, "src", relative);
  const exists = existsSync(target);
  // Git stores LF while upstream's checkout has CRLF: compare text without line endings.
  if (exists && sameText(target, file)) continue;
  if (exists && !overwrite) {
    kept.push(relative);
    continue;
  }
  copied++;
  if (!dry) {
    mkdirSync(path.dirname(target), { recursive: true });
    copyFileSync(file, target);
  }
}

// The kit's stylesheet, minus what src/styles.css owns: the Tailwind import, source scanning and
// the `dark` variant (ours matches both `.dark` and upstream's `[data-theme='dark']`).
const stylesheet = readFileSync(path.join(UPSTREAM_SRC, "app/globals.css"), "utf8")
  .replaceAll("\r\n", "\n")
  .replace(/^@import 'tailwindcss';\n/m, "")
  .replaceAll(/^@source not .*\n/gm, "")
  .replace(/^@custom-variant dark .*\n/m, "");
const kitCss = `/* Generated by scripts/kit-import.mjs from OpenJellyKit src/app/globals.css (MIT). Do not edit. */\n${stylesheet}`;
const kitCssPath = path.join(ROOT, "src/styles/kit.css");
if (!dry && (!existsSync(kitCssPath) || readFileSync(kitCssPath, "utf8") !== kitCss)) {
  mkdirSync(path.dirname(kitCssPath), { recursive: true });
  writeFileSync(kitCssPath, kitCss);
}

console.log(`${dry ? "Would copy" : "Copied"} ${copied} of ${files.size} files from ${UPSTREAM}`);
// Record the new files' lint findings before anything can autofix them: `vp check --fix` would
// otherwise rewrite upstream code (and some unicorn fixes change behaviour on strings).
if (!dry && copied > 0) {
  const absorb = spawnSync(process.execPath, [path.join(ROOT, "lint/ratchet.mjs"), "--absorb"], {
    cwd: ROOT,
    stdio: "inherit",
  });
  if (absorb.status !== 0) process.exitCode = 1;
}

if (kept.length > 0) {
  console.log(
    `Kept ${kept.length} local edits (--overwrite replaces them):\n  ${kept.join("\n  ")}`,
  );
}
console.log(`Packages used: ${[...packages].toSorted((a, b) => a.localeCompare(b)).join(" ")}`);
if (problems.length > 0) {
  console.log(`Problems:\n  ${problems.join("\n  ")}`);
  process.exitCode = 1;
}
