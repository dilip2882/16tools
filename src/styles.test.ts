import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vite-plus/test";

// Guards the one utilities source: every semantic colour a generated component references must be
// mapped in `@theme inline`, and every R2.2 token must exist in both themes.

const root = process.cwd();
const styles = readFileSync(join(root, "src", "styles.css"), "utf8");

const COLOR_TOKENS = [
  "canvas",
  "panel",
  "background",
  "foreground",
  "card",
  "card-foreground",
  "popover",
  "popover-foreground",
  "muted",
  "muted-foreground",
  "accent",
  "accent-foreground",
  "secondary",
  "secondary-foreground",
  "sel",
  "border",
  "input",
  "primary",
  "primary-foreground",
  "ring",
  "success",
  "destructive",
  "cat-image",
  "cat-pdf",
  "cat-data",
  "cat-developer",
  "cat-text",
  "cat-design",
  "cat-files",
  "cat-utilities",
  "cat-business",
  "cat-social",
  "cat-security",
  "cat-media",
];

// Utility names that follow `bg-`/`text-`/`border-`/`ring-`/`fill-` but are not colours.
const NON_COLOR = new Set([
  "transparent",
  "current",
  "inherit",
  "black",
  "white",
  "xs",
  "sm",
  "base",
  "lg",
  "xl",
  "2xl",
  "3xl",
  "4xl",
  "5xl",
  "6xl",
  "7xl",
  "8xl",
  "9xl",
  "left",
  "center",
  "right",
  "justify",
  "start",
  "end",
  "balance",
  "pretty",
  "wrap",
  "nowrap",
  "ellipsis",
  "clip",
  "clip-padding",
  "clip-content",
  "clip-border",
  "clip-text",
  "origin-border",
  "origin-padding",
  "origin-content",
  "none",
  "solid",
  "dashed",
  "dotted",
  "double",
  "hidden",
  "inset",
  "auto",
  "cover",
  "contain",
  "repeat",
  "fixed",
  "local",
  "scroll",
  "collapse",
  "separate",
]);

const COLOR_UTILITY = /\b(?:bg|text|border|ring|fill)-([a-z][a-z0-9]*(?:-[a-z0-9]+)*)/g;

function block(pattern: string) {
  const match = new RegExp(`${pattern}\\s*\\{([\\s\\S]*?)\\n\\}`).exec(styles);
  const source = match?.[1];
  if (source === undefined) throw new Error(`Missing ${pattern} in src/styles.css`);
  return source;
}

function declaredNames(source: string) {
  const names = new Set<string>();
  for (const match of source.matchAll(/--([a-z0-9-]+)\s*:/g)) {
    const name = match[1];
    if (name !== undefined) names.add(name);
  }
  return names;
}

function uiSources() {
  const directory = join(root, "src", "components", "ui");
  const sources: string[] = [];
  for (const entry of readdirSync(directory, { recursive: true, encoding: "utf8" })) {
    if (!entry.endsWith(".ts") && !entry.endsWith(".tsx")) continue;
    sources.push(readFileSync(join(directory, entry), "utf8"));
  }
  return sources;
}

test("every theme colour exists in both :root and .dark", () => {
  const light = declaredNames(block(":root"));
  const dark = declaredNames(block("\\.dark"));
  const missing = COLOR_TOKENS.filter((token) => !light.has(token) || !dark.has(token));
  expect(missing).toEqual([]);
});

test("radius and motion tokens are declared", () => {
  const theme = declaredNames(block("@theme inline"));
  const light = declaredNames(block(":root"));
  expect(["radius-sm", "radius-md", "radius-lg"].filter((name) => !theme.has(name))).toEqual([]);
  expect(["motion-fast", "motion-base", "ease-out"].filter((name) => !light.has(name))).toEqual([]);
});

test("every colour utility used in src/components/ui is mapped in @theme inline", () => {
  const theme = declaredNames(block("@theme inline"));
  const colors = new Set<string>();
  for (const name of theme) {
    if (name.startsWith("color-")) colors.add(name.slice(6));
  }
  const unknown = new Set<string>();
  for (const source of uiSources()) {
    for (const match of source.matchAll(COLOR_UTILITY)) {
      const token = match[1];
      if (token === undefined || NON_COLOR.has(token) || colors.has(token)) continue;
      unknown.add(token);
    }
  }
  expect([...unknown]).toEqual([]);
});
