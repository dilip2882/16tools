import { afterEach, describe, expect, test } from "vite-plus/test";

import type { JsonValue } from "#/lib/json-value";
import {
  applyOperations,
  getState,
  parseOperations,
} from "./commands";
import { initialDoc, type ExportFormat, type PhotoDoc } from "./logic";
import {
  registerPhotoEditorTools,
  type PhotoEditorController,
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

interface FakeController {
  controller: PhotoEditorController;
  current: () => PhotoDoc;
  exportCalls: { format: ExportFormat; quality: number }[];
}

function fakeController(): FakeController {
  let doc: PhotoDoc = initialDoc({ width: 100, height: 50 });
  const exportCalls: { format: ExportFormat; quality: number }[] = [];
  const controller: PhotoEditorController = {
    getState: () => getState(doc),
    runOperations: (operations: JsonValue) => {
      const parsed = parseOperations(operations);
      doc = applyOperations(doc, parsed);
      return getState(doc);
    },
    exportPhoto: async (format, quality) => {
      exportCalls.push({ format, quality });
      return {
        name: `photo-edited.${format}`,
        type: `image/${format}`,
        size: 1024,
        width: 100,
        height: 50,
        format,
      };
    },
  };
  return { controller, current: () => doc, exportCalls };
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

describe("photo editor WebMCP adapter", () => {
  test("is a no-op when the browser has no WebMCP model context", () => {
    setGlobal("document", undefined);
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", undefined);
    const { controller } = fakeController();
    const cleanup = registerPhotoEditorTools(controller);
    expect(() => cleanup()).not.toThrow();
  });

  test("registers three tools on document.modelContext and unregisters on cleanup", async () => {
    const fake = fakeContext();
    setGlobal("document", { modelContext: fake.context });
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", undefined);
    const { controller, current } = fakeController();
    const cleanup = registerPhotoEditorTools(controller);

    expect([...fake.registered.keys()]).toEqual([
      "photo_editor_get_state",
      "photo_editor_run",
      "photo_editor_export",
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

    const stateTool = fake.registered.get("photo_editor_get_state")?.tool;
    expect(stateTool).toBeDefined();
    if (stateTool) {
      const result = await stateTool.execute({});
      expect(result.ok).toBe(true);
      if (result.ok && "state" in result) {
        expect(result.state.width).toBe(100);
        expect(result.state.height).toBe(50);
        expect(result.state.layers).toEqual([]);
      }
      const rejected = await stateTool.execute({ bogus: true });
      expect(rejected.ok).toBe(false);
      if (!rejected.ok) expect(rejected.error).toContain('Unknown option "bogus"');
    }

    const runTool = fake.registered.get("photo_editor_run")?.tool;
    expect(runTool).toBeDefined();
    if (runTool) {
      const result = await runTool.execute({
        operations: [
          { command: "crop", args: { aspect: "1:1" } },
          { command: "add_text", args: { text: "Hi", x: 0.1, y: 0.1 } },
        ],
      });
      expect(result.ok).toBe(true);
      if (result.ok && "applied" in result) {
        expect(result.applied).toBe(2);
        expect(result.state.width).toBe(50);
        expect(result.state.height).toBe(50);
        expect(result.state.layers).toHaveLength(1);
      }
      expect(current().layers).toHaveLength(1);
      const failed = await runTool.execute({
        operations: [{ command: "straighten", args: { degrees: 90 } }],
      });
      expect(failed.ok).toBe(false);
      if (!failed.ok) expect(failed.error).toContain("between -45 and 45");
      expect(current().layers).toHaveLength(1);
    }

    const exportTool = fake.registered.get("photo_editor_export")?.tool;
    expect(exportTool).toBeDefined();
    if (exportTool) {
      const result = await exportTool.execute({});
      expect(result).toMatchObject({
        ok: true,
        name: "photo-edited.png",
        format: "png",
        width: 100,
        height: 50,
      });
      const invalid = await exportTool.execute({ format: "bmp" });
      expect(invalid.ok).toBe(false);
      if (!invalid.ok) expect(invalid.error).toContain('"format" must be png, jpeg or webp');
    }

    for (const tool of fake.registered.values()) {
      expect(tool.options?.signal?.aborted).toBe(false);
    }
    const signals = [...fake.registered.values()].map((entry) => entry.options?.signal);
    cleanup();
    expect(fake.registered.size).toBe(0);
    expect(fake.unregistered).toEqual([
      "photo_editor_get_state",
      "photo_editor_run",
      "photo_editor_export",
    ]);
    for (const signal of signals) {
      expect(signal?.aborted).toBe(true);
    }
    cleanup();
    expect(fake.unregistered).toHaveLength(3);
  });

  test("passes export format and clamped quality to the controller", async () => {
    const fake = fakeContext();
    setGlobal("document", { modelContext: fake.context });
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", undefined);
    const state = fakeController();
    const cleanup = registerPhotoEditorTools(state.controller);
    const exportTool = fake.registered.get("photo_editor_export")?.tool;
    expect(exportTool).toBeDefined();
    if (exportTool) {
      await exportTool.execute({ format: "webp", quality: 150 });
      await exportTool.execute({ format: "jpeg", quality: 0 });
      expect(state.exportCalls).toEqual([
        { format: "webp", quality: 100 },
        { format: "jpeg", quality: 1 },
      ]);
      const badQuality = await exportTool.execute({ quality: "high" });
      expect(badQuality.ok).toBe(false);
      if (!badQuality.ok) expect(badQuality.error).toContain('"quality" must be a number');
    }
    cleanup();
  });

  test("falls back to navigator.modelContext and toolManager", () => {
    const navigatorContext = fakeContext();
    setGlobal("document", { modelContext: undefined });
    setGlobal("navigator", { modelContext: navigatorContext.context });
    setGlobal("toolManager", undefined);
    const first = registerPhotoEditorTools(fakeController().controller);
    expect(navigatorContext.registered.size).toBe(3);
    first();
    expect(navigatorContext.registered.size).toBe(0);

    const managerContext = fakeContext();
    setGlobal("document", undefined);
    setGlobal("navigator", { modelContext: undefined });
    setGlobal("toolManager", managerContext.context);
    const second = registerPhotoEditorTools(fakeController().controller);
    expect(managerContext.registered.size).toBe(3);
    second();
    expect(managerContext.registered.size).toBe(0);
  });
});
