import { describe, expect, test } from "vite-plus/test";

import { TOOLS } from "@/catalog";
import { loadToolSchema } from "@/agent/registry";

import { hasRunner, loadRunner, RUNNER_SLUGS } from "./index";

const HOST_SLUGS = new Set(
  TOOLS.filter((entry) => entry.host === `${entry.category}/${entry.slug}`).map(
    (entry) => entry.slug,
  ),
);

describe("runner registry", () => {
  test("every runner key is a real host tool slug known to the registry", async () => {
    expect(RUNNER_SLUGS.length).toBeGreaterThanOrEqual(20);
    for (const slug of RUNNER_SLUGS) {
      expect(HOST_SLUGS.has(slug), slug).toBe(true);
      expect(hasRunner(slug)).toBe(true);
      expect(await loadToolSchema(slug)).not.toBeNull();
      const runner = await loadRunner(slug);
      expect(runner).not.toBeNull();
      expect(runner?.slug).toBe(slug);
    }
  });

  test("returns null for unknown slugs and presets", async () => {
    expect(hasRunner("no-such-tool")).toBe(false);
    expect(await loadRunner("no-such-tool")).toBeNull();
    expect(hasRunner("pdf-to-jpg")).toBe(false);
    expect(await loadRunner("pdf-to-jpg")).toBeNull();
  });

  test("refuses missing files and invalid options with a ToolError", async () => {
    const merge = await loadRunner("merge-pdf");
    expect(merge).not.toBeNull();
    if (!merge) return;
    const signal = new AbortController().signal;
    await expect(merge.run({ values: {}, files: [], signal })).rejects.toMatchObject({
      name: "ToolError",
    });

    const json = await loadRunner("json-formatter");
    expect(json).not.toBeNull();
    if (!json) return;
    await expect(
      json.run({ values: { bogus: true }, files: [], text: "{}", signal }),
    ).rejects.toMatchObject({ name: "ToolError" });
  });

  test("canvas and pdf.js runners load with their file range", async () => {
    const expected = {
      "pdf-to-images": { minFiles: 1, maxFiles: 500 },
      "image-compressor": { minFiles: 1, maxFiles: 300 },
      "image-resizer": { minFiles: 1, maxFiles: 300 },
      "image-converter": { minFiles: 1, maxFiles: 300 },
    } satisfies Record<string, { minFiles: number; maxFiles: number }>;
    for (const [slug, range] of Object.entries(expected)) {
      const runner = await loadRunner(slug);
      expect(runner).not.toBeNull();
      expect(runner?.slug).toBe(slug);
      expect(runner?.minFiles).toBe(range.minFiles);
      expect(runner?.maxFiles).toBe(range.maxFiles);
    }
  });
});
