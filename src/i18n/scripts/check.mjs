#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Translation-completeness gate: every locale has exactly the base locale's keys, none empty.
// Reads the catalogue directly; needs no compiler. Usage: bun run i18n:check

const I18N_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));

const { locales, baseLocale } = readJson(resolve(I18N_ROOT, "project.inlang", "settings.json"));
const catalogs = new Map(
  locales.map((locale) => [locale, readJson(resolve(I18N_ROOT, "messages", `${locale}.json`))]),
);
const base = catalogs.get(baseLocale);
const problems = [];

for (const [locale, catalog] of catalogs) {
  for (const key of Object.keys(base)) {
    if (!(key in catalog)) problems.push(`${locale}: missing "${key}"`);
  }
  for (const [key, value] of Object.entries(catalog)) {
    if (!(key in base)) problems.push(`${locale}: "${key}" is not in ${baseLocale}`);
    if (typeof value === "string" && value.trim() === "")
      problems.push(`${locale}: "${key}" is empty`);
  }
}

if (problems.length > 0) {
  process.stderr.write(
    `[i18n] ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}\n`,
  );
  process.exitCode = 1;
} else {
  const count = Object.keys(base).filter((key) => key !== "$schema").length;
  process.stdout.write(`[i18n] ${locales.length} locale(s) × ${count} messages are complete.\n`);
}
