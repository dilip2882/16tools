import { expect, test } from "vite-plus/test";

import routes from "#/catalog/file-routes.json";

import { kindOfText, rankIncoming } from "./file-rank";

function pngFile(name = "photo.png"): File {
  return new File(["not really a png"], name, { type: "image/png" });
}

function pdfFile(name = "report.pdf"): File {
  return new File(["not really a pdf"], name, { type: "application/pdf" });
}

test("a PNG ranks image tools first", () => {
  const ranked = rankIncoming({ files: [pngFile()], text: "" }, routes);
  expect(ranked[0]?.href).toBe("/tools/image-compressor/");
  expect(ranked.slice(0, 5).every((tool) => tool.accepts.some((a) => a.startsWith("image")))).toBe(
    true,
  );
});

test("a PDF ranks PDF tools first", () => {
  const ranked = rankIncoming({ files: [pdfFile()], text: "" }, routes);
  expect(ranked[0]?.href).toBe("/tools/merge-pdf/");
  expect(ranked[0]?.title).toBe("Merge PDF");
  expect(ranked.slice(0, 5).every((tool) => tool.accepts.includes("application/pdf"))).toBe(true);
});

test("pasted JSON text routes to JSON tools", () => {
  expect(kindOfText('{"a": 1}')?.id).toBe("application/json");
  expect(kindOfText("[1, 2, 3]")?.id).toBe("application/json");
  expect(kindOfText("just prose")?.id).toBe("text/plain");
  const ranked = rankIncoming({ files: [], text: '{"name": "Ada", "tags": ["a", "b"]}' }, routes);
  expect(ranked[0]?.href).toBe("/tools/json-formatter/");
  expect(ranked.slice(0, 3).every((tool) => tool.accepts.includes("application/json"))).toBe(true);
});

test("an unknown kind ranks nothing rather than crashing", () => {
  const ranked = rankIncoming({ files: [], text: "" }, routes);
  expect(ranked).toEqual([]);
});
