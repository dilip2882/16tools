import { describe, expect, test } from "vite-plus/test";

import { loadToolSchema } from "#/agent/registry";
import type { JsonValue } from "#/lib/json-value";
import { COMMAND_NAMES, MAX_OPERATIONS } from "#/tools/image/photo-editor/commands";

import { loadRunner } from "./index";
import type { RunnerFile, RunnerResult } from "./types";

function imageFile(name = "photo.png"): RunnerFile {
  return {
    name,
    type: "image/png",
    blob: new Blob(["not decoded in these tests"], { type: "image/png" }),
  };
}

async function runPhotoEditor(
  values: Record<string, JsonValue>,
  files: RunnerFile[] = [imageFile()],
): Promise<RunnerResult> {
  const runner = await loadRunner("photo-editor");
  if (!runner) throw new Error("photo-editor runner is not registered");
  return await runner.run({
    values,
    files,
    signal: new AbortController().signal,
  });
}

describe("photo-editor runner", () => {
  test("registers with one-file limits and a schema describing the commands", async () => {
    const runner = await loadRunner("photo-editor");
    expect(runner).not.toBeNull();
    expect(runner?.slug).toBe("photo-editor");
    expect(runner?.minFiles).toBe(1);
    expect(runner?.maxFiles).toBe(1);

    const schema = await loadToolSchema("photo-editor");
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

  test("requires exactly one image file", async () => {
    await expect(
      runPhotoEditor({ operations: [{ command: "reset" }] }, []),
    ).rejects.toThrow(/Attach one image/);
    await expect(
      runPhotoEditor({ operations: [{ command: "reset" }] }, [imageFile(), imageFile("two.png")]),
    ).rejects.toThrow(/takes one image at a time \(got 2 files\)/);
  });

  test("validates the operations list before decoding", async () => {
    await expect(runPhotoEditor({})).rejects.toThrow(/"operations" is required/);
    await expect(runPhotoEditor({ operations: 42 })).rejects.toThrow(/must be an array/);
    await expect(runPhotoEditor({ operations: [] })).rejects.toThrow(/at least 1 command/);
    const tooMany = Array.from({ length: MAX_OPERATIONS + 1 }, () => ({ command: "reset" }));
    await expect(runPhotoEditor({ operations: tooMany })).rejects.toThrow(/At most 30 operations/);
    await expect(runPhotoEditor({ operations: [{ command: "blur", args: {} }] })).rejects.toThrow(
      /unknown command "blur"/,
    );
    await expect(runPhotoEditor({ operations: [{ command: "reset", extra: true }] })).rejects.toThrow(
      /unknown key "extra"/,
    );
    await expect(
      runPhotoEditor({ operations: [{ command: "reset", args: [] }] }),
    ).rejects.toThrow(/"args" must be an object/);
  });

  test("validates command arguments and accepts a JSON string from the chat schema", async () => {
    await expect(
      runPhotoEditor({
        operations: [
          { command: "set_adjustment", args: { adjustment: "exposure", value: "loud" } },
        ],
      }),
    ).rejects.toThrow(/Operation 1 \(set_adjustment\): "value" must be a number/);
    await expect(
      runPhotoEditor({
        operations: "{not json",
      }),
    ).rejects.toThrow(/must be valid JSON/);
    await expect(
      runPhotoEditor({
        operations:
          '[{"command":"set_adjustment","args":{"adjustment":"exposure","value":"loud"}}]',
      }),
    ).rejects.toThrow(/Operation 1 \(set_adjustment\): "value" must be a number/);
    await expect(
      runPhotoEditor({ operations: [{ command: "reset" }], extra: true }),
    ).rejects.toThrow(/Unknown option "extra"/);
  });

  test("reports the failing operation in a multi-step list", async () => {
    await expect(
      runPhotoEditor({
        operations: [
          { command: "reset", args: {} },
          { command: "straighten", args: { degrees: 90 } },
        ],
      }),
    ).rejects.toThrow(/Operation 2 \(straighten\): "degrees" must be between -45 and 45/);
  });
});
