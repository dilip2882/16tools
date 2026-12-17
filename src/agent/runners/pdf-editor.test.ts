import { describe, expect, test } from "vite-plus/test";

import { loadToolSchema } from "#/agent/registry";
import type { JsonValue } from "#/lib/json-value";
import { COMMAND_NAMES, MAX_OPERATIONS } from "#/tools/pdf/pdf-editor/commands";

import { loadRunner } from "./index";
import type { RunnerFile, RunnerResult } from "./types";

async function pdfFile(
  name = "report.pdf",
  sizes: readonly (readonly [number, number])[] = [
    [200, 300],
    [400, 500],
    [600, 700],
  ],
): Promise<RunnerFile> {
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.create();
  for (const [width, height] of sizes) document.addPage([width, height]);
  const saved = await document.save();
  const bytes = new Uint8Array(saved.length);
  bytes.set(saved);
  return { name, type: "application/pdf", blob: new Blob([bytes], { type: "application/pdf" }) };
}

async function runPdfEditor(
  values: Record<string, JsonValue>,
  files?: RunnerFile[],
): Promise<RunnerResult> {
  const runner = await loadRunner("pdf-editor");
  if (!runner) throw new Error("pdf-editor runner is not registered");
  return await runner.run({
    values,
    files: files ?? [await pdfFile()],
    signal: new AbortController().signal,
  });
}

describe("pdf-editor runner", () => {
  test("registers with one-file limits and a schema describing the commands", async () => {
    const runner = await loadRunner("pdf-editor");
    expect(runner).not.toBeNull();
    expect(runner?.slug).toBe("pdf-editor");
    expect(runner?.minFiles).toBe(1);
    expect(runner?.maxFiles).toBe(1);

    const schema = await loadToolSchema("pdf-editor");
    expect(schema).not.toBeNull();
    if (!schema) return;
    const operations = schema.schema.properties.operations;
    expect(operations).toBeDefined();
    const description = operations?.description ?? "";
    expect(description).toContain("JSON");
    expect(description).toContain("max 30");
    for (const name of COMMAND_NAMES) {
      expect(description).toContain(name);
    }
  });

  test("requires exactly one PDF file", async () => {
    await expect(runPdfEditor({ operations: [{ command: "list_pages" }] }, [])).rejects.toThrow(
      /Attach one PDF/,
    );
    await expect(
      runPdfEditor({ operations: [{ command: "list_pages" }] }, [
        await pdfFile(),
        await pdfFile("two.pdf"),
      ]),
    ).rejects.toThrow(/takes one PDF at a time \(got 2 files\)/);
  });

  test("validates the operations list before opening the PDF", async () => {
    await expect(runPdfEditor({})).rejects.toThrow(/"operations" is required/);
    await expect(runPdfEditor({ operations: 42 })).rejects.toThrow(/must be an array/);
    await expect(runPdfEditor({ operations: [] })).rejects.toThrow(/at least 1 command/);
    const tooMany = Array.from({ length: MAX_OPERATIONS + 1 }, () => ({
      command: "list_pages",
    }));
    await expect(runPdfEditor({ operations: tooMany })).rejects.toThrow(/At most 30 operations/);
    await expect(runPdfEditor({ operations: [{ command: "blur", args: {} }] })).rejects.toThrow(
      /unknown command "blur"/,
    );
    await expect(
      runPdfEditor({ operations: [{ command: "list_pages", extra: true }] }),
    ).rejects.toThrow(/unknown key "extra"/);
    await expect(
      runPdfEditor({ operations: [{ command: "list_pages", args: [] }] }),
    ).rejects.toThrow(/"args" must be an object/);
  });

  test("validates command arguments and accepts a JSON string from the chat schema", async () => {
    await expect(
      runPdfEditor({
        operations: [{ command: "rotate_pages", args: { pages: "1", degrees: 45 } }],
      }),
    ).rejects.toThrow(/Operation 1 \(rotate_pages\): "degrees" must be one of 90, 180, 270/);
    await expect(runPdfEditor({ operations: "{not json" })).rejects.toThrow(/must be valid JSON/);
    await expect(
      runPdfEditor({
        operations: '[{"command":"move_page","args":{"from":0,"to":1}}]',
      }),
    ).rejects.toThrow(/Operation 1 \(move_page\): "from" must be at least 1/);
    await expect(
      runPdfEditor({ operations: '[{"command":"list_pages"}]', extra: true }),
    ).rejects.toThrow(/Unknown option "extra"/);
  });

  test("reports the failing operation in a multi-step list", async () => {
    await expect(
      runPdfEditor({
        operations: [
          { command: "list_pages", args: {} },
          { command: "delete_pages", args: { pages: "all" } },
        ],
      }),
    ).rejects.toThrow(/Operation 2 \(delete_pages\): A document needs at least one page/);
  });

  test("rotates page 2, adds text on page 1, deletes page 3 and exports 2 pages", async () => {
    const result = await runPdfEditor({
      operations: [
        { command: "rotate_pages", args: { pages: "2", degrees: 90 } },
        { command: "add_text", args: { page: 1, x: 20, y: 30, text: "Hello PDF" } },
        { command: "delete_pages", args: { pages: "3" } },
      ],
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("report-edited.pdf");
    expect(output?.type).toBe("application/pdf");
    expect(result.summary).toContain("Edited report.pdf");
    expect(result.summary).toContain("rotate_pages, add_text, delete_pages");
    expect(result.summary).toContain("2 pages");
    expect(result.summary).toContain("1 edit");
    expect(result.summary).toContain("rotated 90°");
    if (!output) return;
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(await output.blob.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(saved.getPageCount()).toBe(2);
    expect(saved.getPages()[0]?.getRotation().angle).toBe(0);
    expect(saved.getPages()[1]?.getRotation().angle).toBe(90);
    expect(saved.getPages()[0]?.getSize()).toEqual({ width: 200, height: 300 });
    expect(saved.getPages()[1]?.getSize()).toEqual({ width: 400, height: 500 });
  });

  test("supports list_pages, add_rectangle, highlight, page numbers, undo and redo", async () => {
    const listed = await runPdfEditor({ operations: [{ command: "list_pages" }] });
    expect(listed.outputs[0]?.name).toBe("report-edited.pdf");
    expect(listed.summary).toContain("3 pages");
    expect(listed.summary).toContain("p1 200×300 pt");
    expect(listed.summary).toContain("p2 400×500 pt");

    const drawn = await runPdfEditor({
      operations: [
        { command: "add_rectangle", args: { page: 1, x: 10, y: 10, width: 50, height: 40 } },
        { command: "highlight", args: { page: 2, x: 10, y: 20, width: 80, height: 12 } },
        { command: "undo", args: {} },
        { command: "redo", args: {} },
        { command: "add_page_numbers", args: { position: "bottom-center", start: 1 } },
        { command: "insert_blank_page", args: { after: 3, size: { width: 100, height: 120 } } },
      ],
    });
    expect(drawn.outputs[0]?.name).toBe("report-edited.pdf");
    expect(drawn.summary).toContain("4 pages");
    expect(drawn.summary).toContain("2 edits");
    if (!drawn.outputs[0]) return;
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(await drawn.outputs[0].blob.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(saved.getPageCount()).toBe(4);
    expect(saved.getPages()[3]?.getSize()).toEqual({ width: 100, height: 120 });
  });

  test("accepts operations as a JSON string", async () => {
    const result = await runPdfEditor({
      operations: JSON.stringify([
        { command: "duplicate_page", args: { page: 1 } },
        { command: "move_page", args: { from: 4, to: 1 } },
      ]),
    });
    expect(result.summary).toContain("4 pages");
    if (!result.outputs[0]) return;
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(await result.outputs[0].blob.arrayBuffer(), {
      updateMetadata: false,
    });
    expect(saved.getPageCount()).toBe(4);
    expect(saved.getPages()[0]?.getSize()).toEqual({ width: 600, height: 700 });
    expect(saved.getPages()[1]?.getSize()).toEqual({ width: 200, height: 300 });
    expect(saved.getPages()[2]?.getSize()).toEqual({ width: 200, height: 300 });
    expect(saved.getPages()[3]?.getSize()).toEqual({ width: 400, height: 500 });
  });
});
