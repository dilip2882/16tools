// @vitest-environment jsdom
import { describe, expect, test } from "vite-plus/test";

import { loadRunner } from "./index";

describe("markdown-to-html runner", () => {
  test("renders a Markdown fragment", async () => {
    const runner = await loadRunner("markdown-to-html");
    expect(runner).not.toBeNull();
    if (!runner) return;
    const result = await runner.run({
      values: {},
      files: [],
      text: "# Hi\n\n**bold**",
      signal: new AbortController().signal,
    });
    expect(result.outputs).toHaveLength(1);
    const output = result.outputs[0];
    expect(output?.name).toBe("fragment.html");
    expect(output?.type).toBe("text/html");
    expect(result.summary).toContain("<h1>Hi</h1>");
    expect(result.summary).toContain("<strong>bold</strong>");
    if (output) expect(await output.blob.text()).toBe(result.summary);
  });
});
