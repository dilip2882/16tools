import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { expect, test } from "vite-plus/test";

import { CATEGORY_IDS } from "#/content/categories";
import type { RouteTool } from "#/lib/file-routes";
import type { ToolMeta } from "#/lib/tool";

import type { ToolEntry } from "./types";

// `kit.json` is the catalogue every listing, the sitemap and search read. It is derived from the
// tools' own meta.ts files and committed; `UPDATE_CATALOG=1 bun run test src/catalog` rewrites it.
const KIT_PATH = fileURLToPath(new URL("kit.json", import.meta.url));
// The lazy route list `src/ui/refusal.ts` imports, generated from the same metas.
const FILE_ROUTES_PATH = fileURLToPath(new URL("file-routes.json", import.meta.url));

const metas = import.meta.glob<ToolMeta>("/src/tools/*/*/meta.ts", {
  eager: true,
  import: "default",
});
const components = import.meta.glob("/src/tools/*/*/Tool.tsx");

const order = (entry: ToolEntry) => CATEGORY_IDS.indexOf(entry.category);

function buildEntries(): ToolEntry[] {
  const entries = Object.entries(metas).map(([path, meta]) => {
    expect(path, "folder must be src/tools/<category>/<slug>/").toBe(
      `/src/tools/${meta.category}/${meta.slug}/meta.ts`,
    );
    return {
      slug: meta.slug,
      category: meta.category,
      title: meta.title,
      description: meta.description,
      keywords: meta.keywords,
      host: meta.preset?.of ?? `${meta.category}/${meta.slug}`,
    };
  });
  return entries.toSorted((a, b) => order(a) - order(b) || a.title.localeCompare(b.title, "en"));
}

// One row per own tool that takes files, in the shape `decodeFileRoutes` reads. Presets are left
// out: they run a host tool that is already listed, with the same file kinds.
function buildFileRoutes(): RouteTool[] {
  const routes: RouteTool[] = [];
  const sorted = Object.values(metas).toSorted(
    (a, b) =>
      CATEGORY_IDS.indexOf(a.category) - CATEGORY_IDS.indexOf(b.category) ||
      a.title.localeCompare(b.title, "en"),
  );
  for (const meta of sorted) {
    if (meta.preset !== undefined) continue;
    const accepts = meta.accepts;
    if (!accepts || accepts.kinds.length === 0) continue;
    routes.push({
      href: `/tools/${meta.slug}/`,
      title: meta.title,
      action: accepts.action,
      relevance: accepts.relevance,
      accepts: accepts.kinds,
      produces: meta.produces?.kinds ?? [],
    });
  }
  return routes;
}

const entries = buildEntries();
const fileRoutes = buildFileRoutes();

test("every tool runs code that exists", () => {
  const missing = entries.filter((entry) => !(`/src/tools/${entry.host}/Tool.tsx` in components));
  expect(missing.map((entry) => entry.slug)).toEqual([]);
});

test("slugs are unique: they are the URL", () => {
  const slugs = entries.map((entry) => entry.slug);
  expect(slugs.length).toBe(new Set(slugs).size);
});

test("no tool talks to the network (the site promises nothing leaves the device)", () => {
  const networked = Object.values(metas).filter((meta) => !meta.preset && meta.flags?.network);
  expect(networked.map((meta) => meta.slug)).toEqual([]);
});

test("kit.json matches the tools on disk", () => {
  const expected = `${JSON.stringify(entries, null, 1)}\n`;
  if (process.env.UPDATE_CATALOG === "1") writeFileSync(KIT_PATH, expected);
  expect(readFileSync(KIT_PATH, "utf8")).toBe(expected);
});

test("file-routes.json matches the tools on disk", () => {
  const expected = `${JSON.stringify(fileRoutes, null, 1)}\n`;
  if (process.env.UPDATE_CATALOG === "1") writeFileSync(FILE_ROUTES_PATH, expected);
  expect(readFileSync(FILE_ROUTES_PATH, "utf8")).toBe(expected);
});
