import { expect, test } from "vite-plus/test";

import { give, hasIncoming, take } from "./file-inbox";

test("the inbox hands an offer out once and is then empty", () => {
  const file = new File(["hello"], "note.txt", { type: "text/plain" });
  expect(hasIncoming()).toBe(false);
  expect(take()).toBeUndefined();

  give({ files: [file], text: "" });
  expect(hasIncoming()).toBe(true);
  expect(take()).toEqual({ files: [file], text: "" });
  expect(hasIncoming()).toBe(false);
  expect(take()).toBeUndefined();

  give({ files: [], text: '{"a":1}' });
  expect(take()).toEqual({ files: [], text: '{"a":1}' });
  expect(take()).toBeUndefined();
});
