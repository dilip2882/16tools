import { describe, expect, test } from "vite-plus/test";
import type { Annotation, Highlight, Outline, TextNote } from "./logic";
import {
  applyCommand,
  applyOperations,
  COMMAND_NAMES,
  COMMAND_REFERENCE,
  COMMANDS,
  commandSchema,
  createStudioDoc,
  exportStudio,
  getState,
  MAX_OPERATIONS,
  parseOperations,
  readPageInfos,
  validateCommandArgs,
  type PdfCommandContext,
  type PdfStudioDoc,
} from "./commands";

const PAGES: readonly (readonly [number, number])[] = [
  [200, 300],
  [400, 500],
  [600, 700],
];

async function makePdf(pages: readonly (readonly [number, number])[] = PAGES): Promise<Uint8Array<ArrayBuffer>> {
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.create();
  for (const [width, height] of pages) document.addPage([width, height]);
  const saved = await document.save();
  const bytes = new Uint8Array(saved.length);
  bytes.set(saved);
  return bytes;
}

async function freshDoc(): Promise<PdfStudioDoc> {
  return await createStudioDoc(await makePdf());
}

function textNote(annotation: Annotation | undefined): TextNote {
  if (!annotation || annotation.kind !== "text") throw new Error("expected a text note");
  return annotation;
}

function outline(annotation: Annotation | undefined): Outline {
  if (!annotation || annotation.kind !== "rect") throw new Error("expected a rectangle");
  return annotation;
}

function highlight(annotation: Annotation | undefined): Highlight {
  if (!annotation || annotation.kind !== "highlight") throw new Error("expected a highlight");
  return annotation;
}

function context(fileName = "report.pdf"): PdfCommandContext {
  return { fileName };
}

describe("PDF Studio command registry", () => {
  test("lists every command with fields, schema and reference text", () => {
    expect(COMMAND_NAMES).toEqual([
      "rotate_pages",
      "delete_pages",
      "move_page",
      "duplicate_page",
      "insert_blank_page",
      "add_text",
      "add_rectangle",
      "highlight",
      "add_page_numbers",
      "list_pages",
      "undo",
      "redo",
    ]);
    expect(COMMANDS.map((command) => command.name)).toEqual([...COMMAND_NAMES]);
    for (const name of COMMAND_NAMES) {
      expect(COMMAND_REFERENCE).toContain(name);
    }
    const rotate = COMMANDS.find((command) => command.name === "rotate_pages");
    expect(rotate).toBeDefined();
    if (rotate) {
      const schema = commandSchema(rotate);
      expect(schema.required).toEqual(["pages", "degrees"]);
      expect(schema.properties.degrees?.enum).toEqual([90, 180, 270]);
      expect(schema.additionalProperties).toBe(false);
    }
    const blank = COMMANDS.find((command) => command.name === "insert_blank_page");
    expect(blank).toBeDefined();
    if (blank) {
      const schema = commandSchema(blank);
      expect(schema.required).toEqual(["after"]);
      expect(schema.properties.size).toMatchObject({
        type: "object",
        required: ["width", "height"],
      });
    }
    const list = COMMANDS.find((command) => command.name === "list_pages");
    expect(list).toBeDefined();
    if (list) {
      expect(commandSchema(list).properties).toEqual({});
      expect(commandSchema(list).required).toBeUndefined();
    }
  });

  test("creates a document with page count, sizes and edit summary", async () => {
    const doc = await freshDoc();
    const state = getState(doc);
    expect(state.pageCount).toBe(3);
    expect(state.pages.map((page) => page.width)).toEqual([200, 400, 600]);
    expect(state.pages.map((page) => page.height)).toEqual([300, 500, 700]);
    expect(state.pages.every((page) => page.rotation === 0 && page.edits === 0)).toBe(true);
    expect(state.edits).toBe(0);
    expect(state.canUndo).toBe(false);
    expect(state.canRedo).toBe(false);
  });

  test("list_pages changes nothing and rejects options", async () => {
    const doc = await freshDoc();
    const same = await applyCommand(doc, "list_pages", {});
    expect(same).toBe(doc);
    expect(() => validateCommandArgs("list_pages", { extra: true })).toThrow(
      /This command takes no arguments/,
    );
  });

  test("every command returns a new document and keeps the original untouched", async () => {
    const start = await freshDoc();
    const snapshot = JSON.stringify(start.pages);
    const rotated = await applyCommand(start, "rotate_pages", { pages: "2", degrees: 90 });
    expect(rotated).not.toBe(start);
    expect(rotated.bytes).not.toBe(start.bytes);
    expect(JSON.stringify(start.pages)).toBe(snapshot);
    const undone = await applyCommand(rotated, "undo", {});
    expect(undone.pages).toEqual(start.pages);
    expect(undone.bytes).toBe(start.bytes);
  });
});

describe("rotate_pages", () => {
  test("rotates a single page, all pages and saves PDF rotation", async () => {
    const start = await freshDoc();
    const one = await applyCommand(start, "rotate_pages", { pages: "2", degrees: 90 });
    expect(one.pages[0]).toMatchObject({ width: 200, height: 300, rotation: 0 });
    expect(one.pages[1]).toMatchObject({ width: 500, height: 400, rotation: 90 });
    expect(one.pages[2]).toMatchObject({ width: 600, height: 700, rotation: 0 });

    const all = await applyCommand(one, "rotate_pages", { pages: "all", degrees: 180 });
    expect(all.pages.map((page) => page.rotation)).toEqual([180, 270, 180]);
    expect(all.pages[1]).toMatchObject({ width: 500, height: 400 });

    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(one.bytes, { updateMetadata: false });
    expect(saved.getPages()[1]?.getRotation().angle).toBe(90);
    expect(saved.getPages()[0]?.getRotation().angle).toBe(0);
  });

  test("supports a page list and reports bad selections and angles", async () => {
    const start = await freshDoc();
    const mixed = await applyCommand(start, "rotate_pages", { pages: "1,3", degrees: 270 });
    expect(mixed.pages.map((page) => page.rotation)).toEqual([270, 0, 270]);
    expect(() =>
      validateCommandArgs("rotate_pages", { pages: "all", degrees: 45 }),
    ).toThrow(/"degrees" must be one of 90, 180, 270/);
    await expect(
      applyCommand(start, "rotate_pages", { pages: "9", degrees: 90 }),
    ).rejects.toThrow(/past the end|9/);
    await expect(
      applyCommand(start, "rotate_pages", { pages: "", degrees: 90 }),
    ).rejects.toThrow();
  });
});

describe("page commands", () => {
  test("delete_pages removes listed pages and remaps annotations", async () => {
    let doc = await freshDoc();
    doc = await applyCommand(doc, "add_text", { page: 1, x: 10, y: 10, text: "One" });
    doc = await applyCommand(doc, "add_text", { page: 2, x: 10, y: 10, text: "Two" });
    doc = await applyCommand(doc, "add_text", { page: 3, x: 10, y: 10, text: "Three" });
    const next = await applyCommand(doc, "delete_pages", { pages: "1,3" });
    expect(next.pages).toHaveLength(1);
    expect(next.pages[0]).toMatchObject({ width: 400, height: 500 });
    expect(next.annotations.map((item) => [item.id, item.page])).toEqual([["e2", 1]]);
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(next.bytes, { updateMetadata: false });
    expect(saved.getPageCount()).toBe(1);
    await expect(applyCommand(doc, "delete_pages", { pages: "all" })).rejects.toThrow(
      /at least one page/,
    );
  });

  test("move_page reorders pages and moves their annotations", async () => {
    let doc = await freshDoc();
    doc = await applyCommand(doc, "add_text", { page: 1, x: 10, y: 10, text: "A" });
    doc = await applyCommand(doc, "add_text", { page: 2, x: 10, y: 10, text: "B" });
    doc = await applyCommand(doc, "add_text", { page: 3, x: 10, y: 10, text: "C" });
    const next = await applyCommand(doc, "move_page", { from: 3, to: 1 });
    expect(next.pages.map((page) => page.width)).toEqual([600, 200, 400]);
    expect(next.annotations.map((item) => [textNote(item).text, item.page])).toEqual([
      ["A", 2],
      ["B", 3],
      ["C", 1],
    ]);
    const down = await applyCommand(doc, "move_page", { from: 1, to: 3 });
    expect(down.pages.map((page) => page.width)).toEqual([400, 600, 200]);
    expect(down.annotations.map((item) => [textNote(item).text, item.page])).toEqual([
      ["A", 3],
      ["B", 1],
      ["C", 2],
    ]);
    const same = await applyCommand(doc, "move_page", { from: 2, to: 2 });
    expect(same).toBe(doc);
  });

  test("duplicate_page and insert_blank_page insert bytes and shift annotations", async () => {
    let doc = await freshDoc();
    doc = await applyCommand(doc, "add_text", { page: 2, x: 10, y: 10, text: "B" });
    const duplicated = await applyCommand(doc, "duplicate_page", { page: 1 });
    expect(duplicated.pages.map((page) => page.width)).toEqual([200, 200, 400, 600]);
    expect(duplicated.annotations[0]?.page).toBe(3);

    const blank = await applyCommand(doc, "insert_blank_page", { after: 1 });
    expect(blank.pages.map((page) => [page.width, page.height])).toEqual([
      [200, 300],
      [200, 300],
      [400, 500],
      [600, 700],
    ]);
    expect(blank.annotations[0]?.page).toBe(3);

    const sized = await applyCommand(doc, "insert_blank_page", {
      after: 2,
      size: { width: 100, height: 150 },
    });
    expect(sized.pages[2]).toMatchObject({ width: 100, height: 150 });
    expect(sized.annotations[0]?.page).toBe(2);

    const front = await applyCommand(doc, "insert_blank_page", { after: 0 });
    expect(front.pages[0]).toMatchObject({ width: 595, height: 842 });
    expect(front.annotations[0]?.page).toBe(3);
  });

  test("page commands report actionable range errors", async () => {
    const doc = await freshDoc();
    await expect(applyCommand(doc, "move_page", { from: 0, to: 1 })).rejects.toThrow(
      /"from" must be at least 1/,
    );
    await expect(applyCommand(doc, "move_page", { from: 1, to: 5 })).rejects.toThrow(
      /"to" must be between 1 and 3/,
    );
    await expect(applyCommand(doc, "duplicate_page", { page: 4 })).rejects.toThrow(
      /"page" must be between 1 and 3/,
    );
    await expect(applyCommand(doc, "duplicate_page", { page: 1.5 })).rejects.toThrow(
      /whole number/,
    );
    await expect(applyCommand(doc, "insert_blank_page", { after: 4 })).rejects.toThrow(
      /"after" must be between 0 and 3/,
    );
    await expect(
      applyCommand(doc, "insert_blank_page", { after: 1, size: { width: 0, height: 20 } }),
    ).rejects.toThrow(/positive width and height/);
    expect(() =>
      validateCommandArgs("insert_blank_page", { after: 1, size: { width: "wide", height: 20 } }),
    ).toThrow(/"size.width" must be a number/);
    expect(() =>
      validateCommandArgs("insert_blank_page", {
        after: 1,
        size: { width: 10, height: 20, depth: 3 },
      }),
    ).toThrow(/Unknown option "size.depth"/);
  });
});

describe("annotation commands", () => {
  test("add_text places text in PDF points from the top left with defaults and styles", async () => {
    const doc = await freshDoc();
    const placed = await applyCommand(doc, "add_text", {
      page: 1,
      x: 20,
      y: 30,
      text: "Hello",
    });
    const note = textNote(placed.annotations[0]);
    expect(note).toMatchObject({
      id: "e1",
      page: 1,
      kind: "text",
      text: "Hello",
      size: 12,
      color: "#111111",
      face: "sans",
      bold: false,
    });
    expect(note.mark.x * 200).toBeCloseTo(20, 1);
    expect(note.mark.y * 300).toBeCloseTo(30, 1);
    expect(placed.minted).toBe(1);

    const styled = await applyCommand(doc, "add_text", {
      page: 2,
      x: 30,
      y: 40,
      text: "Styled",
      size: 200,
      color: "#ABCDEF",
      font: "serif",
      bold: true,
    });
    const second = textNote(styled.annotations[0]);
    expect(second).toMatchObject({
      size: 96,
      color: "#abcdef",
      face: "serif",
      bold: true,
    });
    expect(second.mark.x * 400).toBeCloseTo(30, 1);
    expect(second.mark.y * 500).toBeCloseTo(40, 1);

    const clamped = await applyCommand(doc, "add_text", {
      page: 1,
      x: 190,
      y: 290,
      text: "Edge",
      size: 24,
    });
    const edge = textNote(clamped.annotations[0]);
    expect(edge.mark.x + edge.mark.width).toBeLessThanOrEqual(1.000001);
    expect(edge.mark.y + edge.mark.height).toBeLessThanOrEqual(1.000001);
  });

  test("add_text validates page, text, colour and size", async () => {
    const doc = await freshDoc();
    await expect(
      applyCommand(doc, "add_text", { page: 4, x: 1, y: 1, text: "Hi" }),
    ).rejects.toThrow(/"page" must be between 1 and 3/);
    await expect(
      applyCommand(doc, "add_text", { page: 1, x: 1, y: 1, text: "   " }),
    ).rejects.toThrow(/"text" must not be empty/);
    expect(() =>
      validateCommandArgs("add_text", { page: 1, x: 1, y: 1, text: "Hi", color: "red" }),
    ).toThrow(/hex colour/);
    expect(() =>
      validateCommandArgs("add_text", { page: 1, x: -1, y: 1, text: "Hi" }),
    ).toThrow(/"x" must be at least 0/);
    expect(() =>
      validateCommandArgs("add_text", { page: 1, x: 1, y: 1, text: "Hi", extra: true }),
    ).toThrow(/Unknown option "extra". Valid options: page, x, y, text, size, color, font, bold/);
    expect(() =>
      validateCommandArgs("add_text", { page: 1, x: 1, y: 1, text: "Hi", font: "comic" }),
    ).toThrow(/"font" must be one of sans, serif, mono/);
  });

  test("add_rectangle and highlight add boxes in PDF points", async () => {
    const doc = await freshDoc();
    const rect = await applyCommand(doc, "add_rectangle", {
      page: 1,
      x: 20,
      y: 30,
      width: 50,
      height: 60,
      color: "#00AA00",
    });
    const box = outline(rect.annotations[0]);
    expect(box).toMatchObject({ id: "e1", page: 1, color: "#00aa00", width: 2, fill: null });
    expect(box.mark.x * 200).toBeCloseTo(20, 1);
    expect(box.mark.y * 300).toBeCloseTo(30, 1);
    expect(box.mark.width * 200).toBeCloseTo(50, 1);
    expect(box.mark.height * 300).toBeCloseTo(60, 1);

    const marked = await applyCommand(doc, "highlight", {
      page: 2,
      x: 10,
      y: 20,
      width: 100,
      height: 15,
    });
    const mark = highlight(marked.annotations[0]);
    expect(mark).toMatchObject({ id: "e1", page: 2, kind: "highlight", color: "yellow" });
    const green = await applyCommand(doc, "highlight", {
      page: 2,
      x: 10,
      y: 20,
      width: 100,
      height: 15,
      color: "green",
    });
    expect(highlight(green.annotations[0]).color).toBe("green");
  });

  test("box commands report bad sizes, pages and colours", async () => {
    const doc = await freshDoc();
    await expect(
      applyCommand(doc, "add_rectangle", { page: 1, x: 0, y: 0, width: 0, height: 10 }),
    ).rejects.toThrow(/"width" must be greater than 0/);
    await expect(
      applyCommand(doc, "highlight", { page: 1, x: 0, y: 0, width: 10, height: -1 }),
    ).rejects.toThrow(/"height" must be at least 0/);
    await expect(
      applyCommand(doc, "highlight", { page: 1, x: 0, y: 0, width: 10, height: 10, color: "orange" }),
    ).rejects.toThrow(/"color" must be one of yellow, green, pink, blue/);
    await expect(
      applyCommand(doc, "add_rectangle", { page: 9, x: 0, y: 0, width: 10, height: 10 }),
    ).rejects.toThrow(/"page" must be between 1 and 3/);
  });
});

describe("add_page_numbers, undo and redo", () => {
  test("add_page_numbers writes page numbers on every page and keeps page info", async () => {
    const doc = await freshDoc();
    const numbered = await applyCommand(doc, "add_page_numbers", {
      position: "top-right",
      start: 5,
    }, context());
    expect(numbered.pages).toEqual(doc.pages);
    expect(numbered.bytes).not.toBe(doc.bytes);
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(numbered.bytes, { updateMetadata: false });
    expect(saved.getPageCount()).toBe(3);
    await expect(
      applyCommand(doc, "add_page_numbers", { start: 1.5 }),
    ).rejects.toThrow(/whole number/);
    await expect(
      applyCommand(doc, "add_page_numbers", { start: -1 }),
    ).rejects.toThrow(/"start" must be between 0 and 999999/);
    expect(() => validateCommandArgs("add_page_numbers", { position: "center" })).toThrow(
      /"position" must be one of top-left, top-center, top-right, bottom-left, bottom-center, bottom-right/,
    );
  });

  test("undo and redo step through the session history", async () => {
    const start = await freshDoc();
    const rotated = await applyCommand(start, "rotate_pages", { pages: "2", degrees: 90 });
    const text = await applyCommand(rotated, "add_text", {
      page: 1,
      x: 10,
      y: 10,
      text: "Note",
    });
    expect(getState(text)).toMatchObject({ canUndo: true, canRedo: false, edits: 1 });
    const one = await applyCommand(text, "undo", {});
    expect(one.annotations).toEqual([]);
    expect(one.pages[1]?.rotation).toBe(90);
    expect(getState(one)).toMatchObject({ canUndo: true, canRedo: true });
    const back = await applyCommand(one, "undo", {});
    expect(back.pages).toEqual(start.pages);
    expect(back.bytes).toBe(start.bytes);
    expect(getState(back)).toMatchObject({ canUndo: false, canRedo: true });
    const again = await applyCommand(back, "undo", {});
    expect(again).toBe(back);
    const redo = await applyCommand(back, "redo", {});
    expect(redo.pages[1]?.rotation).toBe(90);
    const finish = await applyCommand(redo, "redo", {});
    expect(finish.annotations).toHaveLength(1);
    expect(getState(finish).canRedo).toBe(false);
  });
});

describe("operations and export", () => {
  test("parseOperations validates shape, names and arguments with the failing step", () => {
    expect(() => parseOperations(undefined)).toThrow(/"operations" is required/);
    expect(() => parseOperations("nope")).toThrow(/must be an array/);
    expect(() => parseOperations([])).toThrow(/at least 1 command/);
    const tooMany = Array.from({ length: MAX_OPERATIONS + 1 }, () => ({
      command: "list_pages",
    }));
    expect(() => parseOperations(tooMany)).toThrow(/At most 30 operations/);
    expect(() => parseOperations([{ command: "blur", args: {} }])).toThrow(
      /unknown command "blur"/,
    );
    expect(() => parseOperations([{ command: "list_pages", extra: true }])).toThrow(
      /unknown key "extra"/,
    );
    expect(() => parseOperations([{ command: "list_pages", args: [] }])).toThrow(
      /"args" must be an object/,
    );
    expect(() =>
      parseOperations([
        { command: "list_pages", args: {} },
        { command: "rotate_pages", args: { pages: "1", degrees: 45 } },
      ]),
    ).toThrow(/Operation 2 \(rotate_pages\): "degrees" must be one of 90, 180, 270/);
  });

  test("applyOperations reports the failing operation and supports cancel signals", async () => {
    const start = await freshDoc();
    const operations = parseOperations([
      { command: "list_pages", args: {} },
      { command: "rotate_pages", args: { pages: "1", degrees: 90 } },
    ]);
    const next = await applyOperations(start, operations, context());
    expect(next.pages[0]?.rotation).toBe(90);
    const failed = parseOperations([
      { command: "rotate_pages", args: { pages: "1", degrees: 90 } },
      { command: "delete_pages", args: { pages: "all" } },
    ]);
    await expect(applyOperations(start, failed, context())).rejects.toThrow(
      /Operation 2 \(delete_pages\): A document needs at least one page/,
    );
    const aborted = new AbortController();
    aborted.abort();
    await expect(
      applyOperations(start, parseOperations([{ command: "list_pages" }]), {
        signal: aborted.signal,
      }),
    ).rejects.toMatchObject({ name: "AbortError" });
  });

  test("exports the edited PDF with 2 pages, page 2 rotated and text baked in", async () => {
    const start = await freshDoc();
    const operations = parseOperations([
      { command: "rotate_pages", args: { pages: "2", degrees: 90 } },
      { command: "add_text", args: { page: 1, x: 20, y: 30, text: "Hello PDF" } },
      { command: "delete_pages", args: { pages: "3" } },
    ]);
    const doc = await applyOperations(start, operations, context());
    expect(doc.annotations).toHaveLength(1);
    const result = await exportStudio(doc, context());
    expect(result.name).toBe("report-edited.pdf");
    expect(result.pageCount).toBe(2);
    expect(result.edits).toBe(1);
    expect(result.bytes.byteLength).toBeGreaterThan(0);
    const { PDFDocument } = await import("pdf-lib");
    const saved = await PDFDocument.load(result.bytes, { updateMetadata: false });
    expect(saved.getPageCount()).toBe(2);
    expect(saved.getPages()[0]?.getRotation().angle).toBe(0);
    expect(saved.getPages()[1]?.getRotation().angle).toBe(90);
    const infos = await readPageInfos(result.bytes);
    expect(infos[1]).toMatchObject({ width: 500, height: 400, rotation: 90 });
  });

  test("exports untouched bytes and a default name when there are no annotations", async () => {
    const start = await freshDoc();
    const result = await exportStudio(start, { fileName: "plain.pdf" });
    expect(result.name).toBe("plain-edited.pdf");
    expect(result.bytes).toBe(start.bytes);
    expect(result.edits).toBe(0);
    const fallback = await exportStudio(start, {});
    expect(fallback.name).toBe("document-edited.pdf");
  });
});
