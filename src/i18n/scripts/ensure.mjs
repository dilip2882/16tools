#!/usr/bin/env node
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// Paraglide codegen preflight. `src/i18n/paraglide/` is build output (gitignored), but lint,
// type-check and tests read it before any Vite build runs, so `vite.config.ts` calls
// `ensureCompiled()` first. It compiles only when an entry point is missing.
//
// Usage: node src/i18n/scripts/ensure.mjs [--check] [--force]

const I18N_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
export const PROJECT_DIR = resolve(I18N_ROOT, "project.inlang");
export const OUTDIR = resolve(I18N_ROOT, "paraglide");
const REQUIRED = ["messages.js", "runtime.js", "server.js", "messages/_index.js"];

export function missingGeneratedFiles() {
  return REQUIRED.filter((file) => !existsSync(resolve(OUTDIR, file)));
}

export async function compilerConfig() {
  const config = resolve(PROJECT_DIR, "paraglide.config.mjs");
  const { default: options } = await import(pathToFileURL(config).href);
  return options;
}

export async function compileMessages() {
  const { compile } = await import("@inlang/paraglide-js");
  await compile({ ...(await compilerConfig()), project: PROJECT_DIR, outdir: OUTDIR });
}

export async function ensureCompiled() {
  if (missingGeneratedFiles().length === 0) return false;
  await compileMessages();
  return true;
}

async function main(argv) {
  const missing = missingGeneratedFiles();
  if (argv.includes("--force")) {
    await compileMessages();
    process.stdout.write("[i18n] Compiled.\n");
    return 0;
  }
  if (missing.length === 0) {
    process.stdout.write("[i18n] Paraglide output is present.\n");
    return 0;
  }
  if (argv.includes("--check")) {
    process.stderr.write(`[i18n] Missing generated files: ${missing.join(", ")}\n`);
    return 1;
  }
  await compileMessages();
  process.stdout.write("[i18n] Compiled.\n");
  return 0;
}

if (process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
