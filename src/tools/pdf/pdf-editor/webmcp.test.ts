import { afterEach, describe, expect, test } from "vite-plus/test";

import type { JsonValue } from "#/lib/json-value";
import {
  applyOperations,
  createStudioDoc,
  exportStudio,
  getState,
  parseOperations,
  type PdfStudioDoc,
} from "./commands";
import {
  registerPdfEditorTools,
  type PdfEditorController,
  type WebMcpToolDefinition,
} from "./webmcp";

interface FakeRegistration {
  tool: WebMcpToolDefinition;
  options: { signal?: AbortSignal } | undefined;
}

interface FakeModelContext {
  registerTool(tool: WebMcpToolDefinition, options?: { signal?: AbortSignal }): Promise<void>;
  unregisterTool(name: string): void;
}

interface FakeDocument {
  modelContext?: FakeModelContext;
}

interface FakeNavigator {
  modelContext?: FakeModelContext;
}

interface FakeContext {
  context: FakeModelContext;
  registered: Map<string, FakeRegistration>;
  unregistered: string[];
}

function fakeContext(): FakeContext {
  const registered = new Map<string, FakeRegistration>();
  const unregistered: string[] = [];
  const context: FakeModelContext = {
    registerTool(tool, options) {
      registered.set(tool.name, { tool, options });
      return Promise.resolve();
    },
    unregisterTool(name) {
      unregistered.push(name);
      registered.delete(name);
    },
  };
  return { context, registered, unregistered };
}

async function makePdf(): Promise<Uint8Array<ArrayBuffer>> {
  const { PDFDocument } = await import("pdf-lib");
  const document = await PDFDocument.create();
  document.addPage([200, 300]);
  document.addPage([400, 500]);
  document.addPage([600, 700]);
  const saved = await document.save();
  const bytes = new Uint8Array(saved.length);
  bytes.set(saved);
  return bytes;
}

interface FakeController {
  controller: PdfEditorController;
  current: () => PdfStudioDoc;
  exportCalls: () => number;
}

async function fakeController(): Promise<FakeController> {
  let doc = await createStudioDoc(await makePdf());
  let exportCalls = 0;
  const controller: PdfEditorController = {
    getState: async () => getState(doc),
    runOperations: async (operations: JsonValue) => {
      const parsed = parseOperations(operations);
      doc = await applyOperations(doc, parsed, { fileName: "report.pdf" });
      return getState(doc);
    },
    exportPdf: async () => {
      exportCalls += 1;
      const result = await exportStudio(doc, { fileName: "report.pdf" });
      return {
        name: result.name,
        type: "application/pdf",
        size: result.bytes.byteLength,
        pageCount: result.pageCount,
        edits: result.edits,
      };
    },
  };
  return { controller, current: () => doc, exportCalls: () => exportCalls };
}

const savedGlobals = new Map<string, PropertyDescriptor | undefined>();

function setGlobal(
  key: "document" | "navigator" | "toolManager",
  value: FakeDocument | FakeNavigator | FakeModelContext | undefined,
): void {
  if (!savedGlobals.has(key)) {
    savedGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
  }
  Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
}

afterEach(() => {
  for (const [key, descriptor] of savedGlobals) {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else Reflect.deleteProperty(globalThis, key);
  }
  savedGlobals.clear();
});

describe("PDF Studio WebMCP adapter", () => {
  test("is a no-op when the browser has no WebMCP model context", async () => {
    setGlobal("document", undefined);
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", undefined);
    const { controller } = await fakeController();
    const cleanup = registerPdfEditorTools(controller);
    expect(() => cleanup()).not.toThrow();
  });

  test("registers three tools on document.modelContext and unregisters on cleanup", async () => {
    const fake = fakeContext();
    setGlobal("document", { modelContext: fake.context });
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", undefined);
    const state = await fakeController();
    const cleanup = registerPdfEditorTools(state.controller);

    expect([...fake.registered.keys()]).toEqual([
      "pdf_editor_get_state",
      "pdf_editor_run",
      "pdf_editor_export",
    ]);
    for (const registration of fake.registered.values()) {
      expect(registration.options?.signal).toBeInstanceOf(AbortSignal);
      expect(registration.tool.naturalLanguageProperties.description).toBe(
        registration.tool.description,
      );
      expect(registration.tool.naturalLanguageProperties.inputSchema).toEqual(
        registration.tool.inputSchema,
      );
      expect(registration.tool.naturalLanguageProperties.outputSchema).toBeDefined();
      expect(registration.tool.naturalLanguageProperties.annotations).toEqual(
        registration.tool.annotations,
      );
    }

    const stateTool = fake.registered.get("pdf_editor_get_state")?.tool;
    expect(stateTool).toBeDefined();
    if (stateTool) {
      const result = await stateTool.execute({});
      expect(result.ok).toBe(true);
      if (result.ok && "state" in result) {
        expect(result.state.pageCount).toBe(3);
        expect(result.state.pages[0]).toMatchObject({ width: 200, height: 300, rotation: 0 });
      }
      const rejected = await stateTool.execute({ bogus: true });
      expect(rejected.ok).toBe(false);
      if (!rejected.ok) expect(rejected.error).toContain('Unknown option "bogus"');
    }

    const runTool = fake.registered.get("pdf_editor_run")?.tool;
    expect(runTool).toBeDefined();
    if (runTool) {
      const result = await runTool.execute({
        operations: [
          { command: "rotate_pages", args: { pages: "2", degrees: 90 } },
          { command: "add_text", args: { page: 1, x: 20, y: 30, text: "Hi" } },
          { command: "delete_pages", args: { pages: "3" } },
        ],
      });
      expect(result.ok).toBe(true);
      if (result.ok && "applied" in result) {
        expect(result.applied).toBe(3);
        expect(result.state.pageCount).toBe(2);
        expect(result.state.pages[1]).toMatchObject({ rotation: 90, width: 500, height: 400 });
        expect(result.state.edits).toBe(1);
      }
      expect(state.current().pages).toHaveLength(2);
      const failed = await runTool.execute({
        operations: [{ command: "rotate_pages", args: { pages: "all", degrees: 45 } }],
      });
      expect(failed.ok).toBe(false);
      if (!failed.ok) expect(failed.error).toContain('"degrees" must be one of 90, 180, 270');
      expect(state.current().pages).toHaveLength(2);
    }

    const exportTool = fake.registered.get("pdf_editor_export")?.tool;
    expect(exportTool).toBeDefined();
    if (exportTool) {
      const result = await exportTool.execute({});
      expect(result).toMatchObject({
        ok: true,
        name: "report-edited.pdf",
        type: "application/pdf",
        pageCount: 2,
        edits: 1,
      });
      expect(state.exportCalls()).toBe(1);
      const rejected = await exportTool.execute({ format: "pdf" });
      expect(rejected.ok).toBe(false);
      if (!rejected.ok) expect(rejected.error).toContain('Unknown option "format"');
      expect(state.exportCalls()).toBe(1);
    }

    for (const tool of fake.registered.values()) {
      expect(tool.options?.signal?.aborted).toBe(false);
    }
    const signals = [...fake.registered.values()].map((entry) => entry.options?.signal);
    cleanup();
    expect(fake.registered.size).toBe(0);
    expect(fake.unregistered).toEqual([
      "pdf_editor_get_state",
      "pdf_editor_run",
      "pdf_editor_export",
    ]);
    for (const signal of signals) {
      expect(signal?.aborted).toBe(true);
    }
    cleanup();
    expect(fake.unregistered).toHaveLength(3);
  });

  test("falls back to navigator.modelContext and toolManager", async () => {
    const navigatorContext = fakeContext();
    setGlobal("document", { modelContext: undefined });
    setGlobal("navigator", { modelContext: navigatorContext.context });
    setGlobal("toolManager", undefined);
    const first = registerPdfEditorTools((await fakeController()).controller);
    expect(navigatorContext.registered.size).toBe(3);
    first();
    expect(navigatorContext.registered.size).toBe(0);

    const managerContext = fakeContext();
    setGlobal("document", undefined);
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", managerContext.context);
    const second = registerPdfEditorTools((await fakeController()).controller);
    expect(managerContext.registered.size).toBe(3);
    second();
    expect(managerContext.registered.size).toBe(0);
  });
});
