import { describe, expect, test } from "vite-plus/test";

import type { FieldValue } from "@/lib/fields";

import { loadRunner } from "./index";
import type { RunnerFile, RunnerResult } from "./types";

interface RunOptions {
  values?: Record<string, FieldValue>;
  files?: RunnerFile[];
  text?: string;
}

async function run(slug: string, options: RunOptions = {}): Promise<RunnerResult> {
  const runner = await loadRunner(slug);
  if (!runner) throw new Error(`No runner for ${slug}`);
  return await runner.run({
    values: options.values ?? {},
    files: options.files ?? [],
    text: options.text,
    signal: new AbortController().signal,
  });
}

async function makePdf(pages: number): Promise<Uint8Array<ArrayBuffer>> {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const document = await PDFDocument.create();
  const font = await document.embedFont(StandardFonts.Helvetica);
  for (let index = 0; index < pages; index += 1) {
    const page = document.addPage([200, 200]);
    page.drawText(`Page ${index + 1}`, { x: 20, y: 100, size: 16, font });
  }
  const saved = await document.save();
  const bytes = new Uint8Array(saved.length);
  bytes.set(saved);
  return bytes;
}

async function pdfFile(name: string, pages: number): Promise<RunnerFile> {
  const bytes = await makePdf(pages);
  return { name, type: "application/pdf", blob: new Blob([bytes], { type: "application/pdf" }) };
}

async function pageCount(file: RunnerFile): Promise<number> {
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.load(await file.blob.arrayBuffer(), {
    updateMetadata: false,
  });
  return document.getPageCount();
}

async function blobText(file: RunnerFile): Promise<string> {
  return await file.blob.text();
}

const PIXEL_PNG = Uint8Array.from(
  atob(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  ),
  (char) => char.charCodeAt(0),
);

describe("pdf runners", () => {
  test("merge-pdf joins PDFs into one file", async () => {
    const first = await pdfFile("first.pdf", 2);
    const second = await pdfFile("second.pdf", 1);
    const result = await run("merge-pdf", { files: [first, second] });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("first-merged.pdf");
    expect(output?.type).toBe("application/pdf");
    if (output) expect(await pageCount(output)).toBe(3);
    expect(result.summary).toContain("Merged 2 PDFs");
    expect(result.summary).toContain("→");
  });

  test("split-pdf makes one PDF per page in each mode", async () => {
    const result = await run("split-pdf", {
      files: [await pdfFile("report.pdf", 3)],
      values: { mode: "each" },
    });
    expect(result.outputs).toHaveLength(3);
    expect(result.outputs.map((output) => output.name)).toEqual([
      "report-page-1.pdf",
      "report-page-2.pdf",
      "report-page-3.pdf",
    ]);
    expect(result.outputs.every((output) => output.type === "application/pdf")).toBe(true);
    expect(result.summary).toContain("3 PDFs");
  });

  test("rotate-pdf turns pages and keeps the PDF", async () => {
    const result = await run("rotate-pdf", {
      files: [await pdfFile("report.pdf", 2)],
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name.endsWith(".pdf")).toBe(true);
    expect(output?.type).toBe("application/pdf");
    if (output) expect(await pageCount(output)).toBe(2);
    expect(result.summary).toContain("Rotated 2 pages");
  });

  test("extract-pdf-pages keeps only the listed pages", async () => {
    const result = await run("extract-pdf-pages", {
      files: [await pdfFile("report.pdf", 3)],
      values: { pages: "2" },
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("report-extracted.pdf");
    expect(output?.type).toBe("application/pdf");
    if (output) expect(await pageCount(output)).toBe(1);
    expect(result.summary).toContain("1 page");
  });

  test("compress-pdf optimizes a lossless PDF with a readable summary", async () => {
    const result = await run("compress-pdf", {
      files: [await pdfFile("report.pdf", 1)],
      values: { method: "optimize", level: "lossless" },
    });
    expect(result.outputs.length).toBeLessThanOrEqual(1);
    expect(result.summary.length).toBeGreaterThan(0);
    const output = result.outputs[0];
    if (output) {
      expect(output.name).toBe("report-compressed.pdf");
      expect(output.type).toBe("application/pdf");
    }
  });

  test("images-to-pdf builds a PDF from a PNG", async () => {
    const result = await run("images-to-pdf", {
      files: [
        {
          name: "pixel.png",
          type: "image/png",
          blob: new Blob([PIXEL_PNG], { type: "image/png" }),
        },
      ],
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("pixel.pdf");
    expect(output?.type).toBe("application/pdf");
    if (output) expect(await pageCount(output)).toBe(1);
    expect(result.summary).toContain("Created PDF from 1 image");
  });
});

describe("text and data runners", () => {
  test("word-counter reports counts in a text file", async () => {
    const result = await run("word-counter", { text: "Hello world.\n\nSecond sentence here." });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("word-counter-report.txt");
    expect(output?.type).toBe("text/plain");
    if (output) expect(await blobText(output)).toBe(result.summary);
    expect(result.summary).toContain("Words");
  });

  test("json-formatter formats and sorts keys", async () => {
    const result = await run("json-formatter", {
      text: '{"b":1,"a":2}',
      values: { indent: "2", sortKeys: true },
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("formatted.json");
    expect(output?.type).toBe("application/json");
    expect(result.summary).toContain('"a": 2');
    expect(result.summary).toContain('"b": 1');
    if (output) expect(await blobText(output)).toBe(result.summary);
  });

  test("csv-json-converter converts both directions", async () => {
    const toJson = await run("csv-json-converter", { text: "name,age\nAda,36\n" });
    expect(toJson.outputs[0]?.name).toBe("data.json");
    expect(toJson.outputs[0]?.type).toBe("application/json");
    expect(toJson.summary).toContain('"Ada"');

    const toCsv = await run("csv-json-converter", {
      text: '[{"name":"Ada","age":36}]',
      values: { direction: "json-to-csv" },
    });
    expect(toCsv.outputs[0]?.name).toBe("data.csv");
    expect(toCsv.outputs[0]?.type).toBe("text/csv");
    expect(toCsv.summary).toContain("Ada,36");
  });

  test("base64 encodes and decodes text", async () => {
    const encoded = await run("base64", { text: "hello world" });
    expect(encoded.outputs[0]?.name).toBe("encoded.txt");
    expect(encoded.summary).toBe("aGVsbG8gd29ybGQ=");

    const decoded = await run("base64", {
      text: "aGVsbG8gd29ybGQ=",
      values: { mode: "decode" },
    });
    expect(decoded.outputs[0]?.name).toBe("decoded.txt");
    expect(decoded.summary).toBe("hello world");
  });

  test("case-converter changes case", async () => {
    const result = await run("case-converter", { text: "hello world" });
    expect(result.outputs[0]?.name).toBe("converted.txt");
    expect(result.summary).toBe("Hello World");
  });

  test("truncates long text summaries to 4000 characters", async () => {
    const result = await run("case-converter", {
      text: "a".repeat(5000),
      values: { style: "upper" },
    });
    expect(result.summary).toHaveLength(4000);
    expect(result.summary.endsWith("…")).toBe(true);
    const output = result.outputs[0];
    if (output) expect(await blobText(output)).toHaveLength(5000);
  });
});

describe("security and generator runners", () => {
  test("hash-generator hashes text into a report", async () => {
    const result = await run("hash-generator", { text: "abc" });
    expect(result.outputs[0]?.name).toBe("hash-generator-report.txt");
    expect(result.outputs[0]?.type).toBe("text/plain");
    expect(result.summary).toContain(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
    expect(result.summary).toContain("SHA-256");
  });

  test("hash-generator hashes an attached file", async () => {
    const result = await run("hash-generator", {
      files: [
        {
          name: "abc.txt",
          type: "text/plain",
          blob: new Blob(["abc"], { type: "text/plain" }),
        },
      ],
    });
    expect(result.summary).toContain(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  test("qr-code-generator writes an SVG", async () => {
    const result = await run("qr-code-generator", {
      values: { text: "hello", size: 256 },
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("qr-code.svg");
    expect(output?.type).toBe("image/svg+xml");
    if (output) {
      const svg = await blobText(output);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain("<path");
    }
    expect(result.summary).toContain("QR code");
  });

  test("uuid-generator writes a v4 UUID", async () => {
    const result = await run("uuid-generator");
    expect(result.outputs[0]?.name).toBe("uuids.txt");
    expect(result.summary).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    const output = result.outputs[0];
    if (output) expect(await blobText(output)).toBe(result.summary);
  });

  test("password-generator writes a password with the requested length and types", async () => {
    const result = await run("password-generator", { values: { length: 32 } });
    expect(result.outputs[0]?.name).toBe("passwords.txt");
    expect(result.summary).toHaveLength(32);
    expect(result.summary).toMatch(/[a-z]/);
    expect(result.summary).toMatch(/[A-Z]/);
    expect(result.summary).toMatch(/\d/);
    expect(result.summary).toMatch(/[^A-Za-z\d]/);
    const output = result.outputs[0];
    if (output) expect(await blobText(output)).toBe(result.summary);
  });
});
