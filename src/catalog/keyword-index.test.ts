import { describe, expect, test } from "vite-plus/test";

import { loadKeywordIndex } from "./keyword-index";

describe("loadKeywordIndex", () => {
  test("maps every slug to its keywords, loading once", async () => {
    const first = loadKeywordIndex();
    expect(loadKeywordIndex()).toBe(first);
    const index = await first;
    expect(index.get("merge-pdf")?.length).toBeGreaterThan(0);
  });
});
