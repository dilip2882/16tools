import { expect, test } from "vite-plus/test";

import kit from "#/catalog/kit.json" with { type: "json" };

import { loadMeta, loadToolComponent } from "./index";

// Transforms 845 modules on first import: many seconds while the whole suite runs at once.
test("every catalogue tool's meta loads through its category", async () => {
  const missing: string[] = [];
  for (const entry of kit) {
    const meta = await loadMeta(`${entry.category}/${entry.slug}`);
    if (meta?.slug !== entry.slug) missing.push(entry.slug);
  }
  expect(missing).toEqual([]);
}, 60_000);

test("an unknown tool has no meta and no component", async () => {
  expect(await loadMeta("pdf/no-such-tool")).toBeUndefined();
  expect(await loadMeta("nowhere/no-such-tool")).toBeUndefined();
  await expect(loadToolComponent("nowhere/no-such-tool")).rejects.toThrow("No tool");
});
