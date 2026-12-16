import { describe, expect, test } from "vite-plus/test";

import { TOOLS } from "@/catalog";
import type { ToolEntry } from "@/catalog/types";
import compressMeta from "@/tools/pdf/compress-pdf/meta";

import {
  describeTool,
  loadToolSchema,
  searchTools,
  toolName,
  type DescribableTool,
} from "./registry";

function hostEntries(): ToolEntry[] {
  const hosts: ToolEntry[] = [];
  for (const entry of TOOLS) {
    if (entry.host === `${entry.category}/${entry.slug}`) hosts.push(entry);
  }
  return hosts;
}

const HOSTS = hostEntries();

describe("toolName", () => {
  test("maps slugs to stable snake_case names", () => {
    expect(toolName("compress-pdf")).toBe("compress_pdf");
    expect(toolName("pdf-to-images")).toBe("pdf_to_images");
    expect(toolName("8d-audio-converter")).toBe("tool__8d_audio_converter");
  });

  test("every host tool has a unique valid name", () => {
    const names = new Set<string>();
    const invalid: string[] = [];
    const duplicates: string[] = [];
    for (const entry of HOSTS) {
      const name = toolName(entry.slug);
      if (!/^[a-z][a-z0-9_]{1,63}$/.test(name)) invalid.push(`${entry.slug} -> ${name}`);
      if (names.has(name)) duplicates.push(name);
      names.add(name);
    }
    expect(invalid).toEqual([]);
    expect(duplicates).toEqual([]);
    expect(names.size).toBe(HOSTS.length);
  });
});

describe("describeTool", () => {
  test("describes a catalogue host entry", () => {
    const entry = HOSTS.find((candidate) => candidate.slug === "compress-pdf");
    expect(entry).toBeDefined();
    if (!entry) return;
    const descriptor = describeTool(entry);
    expect(descriptor).toMatchObject({
      name: "compress_pdf",
      slug: "compress-pdf",
      title: "Compress PDF",
      category: "pdf",
    });
    expect(descriptor.description.length).toBeLessThanOrEqual(400);
  });

  test("adds accepts and produces kinds from full tool meta", () => {
    const descriptor = describeTool(compressMeta);
    expect(descriptor.description).toContain("Accepts application/pdf.");
    expect(descriptor.description).toContain("Produces application/pdf.");
    expect(descriptor.description.length).toBeLessThanOrEqual(400);
  });

  test("every host descriptor description fits in 400 characters", () => {
    const tooLong: string[] = [];
    for (const entry of HOSTS) {
      const descriptor = describeTool(entry);
      if (descriptor.description.length > 400 || descriptor.description.length === 0) {
        tooLong.push(entry.slug);
      }
    }
    expect(tooLong).toEqual([]);
  });

  test("caps long descriptions with an ellipsis", () => {
    const long: DescribableTool = {
      slug: "test-tool",
      category: "files",
      title: "Test Tool",
      description: "x".repeat(500),
    };
    const descriptor = describeTool(long);
    expect(descriptor.description).toHaveLength(400);
    expect(descriptor.description.endsWith("…")).toBe(true);
  });
});

describe("searchTools", () => {
  test('finds compress_pdf for "make my pdf smaller"', () => {
    const results = searchTools("make my pdf smaller");
    expect(results.map((result) => result.name)).toContain("compress_pdf");
    expect(results[0]?.name).toBe("compress_pdf");
  });

  test("returns names, titles and descriptions within the limit", () => {
    const results = searchTools("pdf", { limit: 2 });
    expect(results.length).toBeLessThanOrEqual(2);
    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      expect(Object.keys(result).toSorted()).toEqual(["description", "name", "title"]);
    }
  });

  test("folds preset keywords and titles into their host", () => {
    const results = searchTools("change pdf password", { limit: 8 });
    expect(results.map((result) => result.name)).toContain("protect_pdf");
  });
});

describe("loadToolSchema", () => {
  test("lazily loads compress-pdf options and schema", async () => {
    const loaded = await loadToolSchema("compress-pdf");
    expect(loaded).not.toBeNull();
    if (!loaded) return;
    expect(loaded.fields.method?.kind).toBe("select");
    expect(loaded.schema.properties.method?.type).toBe("string");
    expect(loaded.schema.additionalProperties).toBe(false);
  });

  test("returns null for presets, unknown slugs and tools without options", async () => {
    expect(await loadToolSchema("pdf-to-png")).toBeNull();
    expect(await loadToolSchema("no-such-tool")).toBeNull();
  });
});
