import { describe, expect, test } from "vite-plus/test";

import { countText } from "./count";

describe("countText", () => {
  test("empty text has no words and no reading time", () => {
    expect(countText("")).toEqual({ words: 0, characters: 0, sentences: 0, readingMinutes: 0 });
  });

  test("counts words, sentences and graphemes", () => {
    const stats = countText("Hello world. This is 16tools! 👍🏽");
    expect(stats.words).toBe(5);
    expect(stats.sentences).toBe(3);
    expect(stats.characters).toBe(31);
    expect(stats.readingMinutes).toBe(1);
  });
});
