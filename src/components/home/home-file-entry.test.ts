import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vite-plus/test";

const root = process.cwd();
const source = (path: string) => readFileSync(join(root, path), "utf8");

test("the file launcher is its own lazy chunk, not part of the home page's first load", () => {
  const page = source("src/components/catalog/home-page.tsx");
  const entry = source("src/components/home/home-file-entry.tsx");
  expect(page).not.toContain("file-launcher");
  expect(entry).not.toMatch(/from\s+["'][^"']*file-launcher["']/);
  expect(entry).toContain('import("./file-launcher")');
});

test("the launcher chunk imports no sidebar, site icons or shared messages", () => {
  const launcher = source("src/components/home/file-launcher.tsx");
  expect(launcher).not.toContain("#/i18n/messages");
  expect(launcher).not.toContain("#/components/site/icons");
  expect(launcher).not.toContain("#/components/shell/sidebar");
  expect(launcher).not.toContain("#/content/categories");
});
