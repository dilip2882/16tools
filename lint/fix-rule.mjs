// Applies oxlint's autofix for ONE ratchet rule to the files the ratchet lists for it, then run
// `node lint/ratchet.mjs --prune` and the full gate. Only rules whose fix provably keeps behaviour
// are allowed. Rejected (2026-12-14): unicorn/catch-error-name rewrites `{ cause }` to `{ error }`;
// unicorn/explicit-length-check turns `if (box.size)` on objects into an always-false `> 0`;
// unicorn/prefer-at breaks `a[a.length - 1] = v`. Every category is switched off so no default
// rule's fix rides along (one once changed `[...s].length` to `s.length`).
// consistent-type-definitions is a "dangerous" fix in oxlint only because an interface has no
// implicit index signature; types vanish at runtime, so `check-types` catches every such case.
//
//   node lint/fix-rule.mjs <rule>
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { LINT_RATCHET } from "./ratchet-list.ts";

const SAFE = {
  "unicorn/escape-case": ["unicorn", "unicorn/escape-case", "error"],
  "unicorn/prefer-string-replace-all": ["unicorn", "unicorn/prefer-string-replace-all", "error"],
  "eslint/curly": ["eslint", "curly", ["error", "multi-line"]],
  "typescript/consistent-type-definitions": [
    "typescript",
    "typescript/consistent-type-definitions",
    ["error", "interface"],
    "--fix-dangerously",
  ],
};

const root = fileURLToPath(new URL("..", import.meta.url));
const rule = process.argv[2];
if (!(rule in SAFE)) {
  report(`Not an allowed rule: ${rule}. Allowed: ${Object.keys(SAFE).join(", ")}`);
  process.exit(1);
}
const files = LINT_RATCHET[rule] ?? [];
const [plugin, name, setting, mode = "--fix"] = SAFE[rule];
const off = ["correctness", "suspicious", "pedantic", "perf", "style", "restriction", "nursery"];
const config = join(mkdtempSync(join(tmpdir(), "fix-rule-")), "oxlint.json");
writeFileSync(
  config,
  JSON.stringify({
    plugins: [plugin],
    categories: Object.fromEntries(off.map((category) => [category, "off"])),
    rules: { [name]: setting },
  }),
);
const binary = join(
  root,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "oxlint.exe" : "oxlint",
);
// Batches: Windows refuses a command line over 32K characters, and a refused spawn is silent here.
for (let at = 0; at < files.length; at += 100) {
  const run = spawnSync(binary, ["-c", config, mode, ...files.slice(at, at + 100)], {
    cwd: root,
    stdio: "ignore",
  });
  if (run.error) throw run.error;
}

const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
const touched = git("diff", "--name-only")
  .split("\n")
  .filter((file) => files.includes(file));
// oxlint writes CRLF on Windows.
for (const file of touched) {
  const path = join(root, file);
  writeFileSync(path, readFileSync(path, "utf8").replaceAll("\r\n", "\n"));
}
if (rule === "eslint/curly") for (const file of touched) rebuildBlocks(file);
report(`${rule}: ${touched.length} of ${files.length} files changed`);

function report(message) {
  process.stderr.write(`${message}\n`);
}

/** Closing braces at the end of a line. */
function trailingBraces(line) {
  return /\}*$/.exec(line.trimEnd())[0].length;
}

/**
 * oxlint's curly fix writes `if (x)\n    {stmt;}`, and kit files are never formatted. Rebuild each
 * one as a normal block. The fix only inserts characters, so each changed line pairs with its
 * original; the braces it added mark where a block opens and closes.
 */
function rebuildBlocks(file) {
  const opens = new Set();
  const closes = new Map();
  const diff = git("diff", "-U0", "--", file).split("\n");
  for (const [index, line] of diff.entries()) {
    const hunk = /^@@ -\d+(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(line);
    if (!hunk) continue;
    const removedCount = hunk[1] === undefined ? 1 : Number(hunk[1]);
    const addedCount = hunk[3] === undefined ? 1 : Number(hunk[3]);
    if (removedCount !== addedCount) {
      report(`  left as fixed: ${file} (uneven hunk)`);
      return;
    }
    const start = Number(hunk[2]) - 1;
    const removed = diff.slice(index + 1, index + 1 + removedCount).map((text) => text.slice(1));
    const added = diff
      .slice(index + 1 + removedCount, index + 1 + 2 * addedCount)
      .map((text) => text.slice(1));
    for (const [offset, text] of added.entries()) {
      if (/^\s*\{/.test(text) && !/^\s*\{/.test(removed[offset])) opens.add(start + offset);
      const count = trailingBraces(text) - trailingBraces(removed[offset]);
      if (count > 0) closes.set(start + offset, count);
    }
  }
  if (opens.size === 0) return;
  const path = join(root, file);
  const source = readFileSync(path, "utf8").split("\n");
  const output = [...source];
  const after = new Map();
  const stack = [];
  for (let line = 0; line < source.length; line++) {
    if (opens.has(line)) {
      const header = source[line - 1];
      // A trailing comment would swallow the brace (a regex holding `//` lands here too).
      if (header.includes("//")) {
        report(`  left as fixed: ${file}:${line + 1} (\`//\` on the header line)`);
        return;
      }
      stack.push(/^\s*/.exec(header)[0]);
      output[line - 1] = `${output[line - 1].trimEnd()} {`;
      output[line] = output[line].replace(/^(\s*)\{/, "$1");
    }
    const count = closes.get(line) ?? 0;
    if (count === 0) continue;
    if (stack.length < count) {
      report(`  left as fixed: ${file}:${line + 1} (unbalanced)`);
      return;
    }
    output[line] = output[line].replace(new RegExp(`\\}{${count}}\\s*$`), "").trimEnd();
    after.set(
      line,
      Array.from({ length: count }, () => `${stack.pop()}}`),
    );
  }
  writeFileSync(
    path,
    output.flatMap((text, line) => [text, ...(after.get(line) ?? [])]).join("\n"),
  );
}
