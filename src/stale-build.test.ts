import { expect, test } from "vite-plus/test";

import { isLoadFailure } from "./stale-build";

test("a missing chunk from an older deploy counts as a load failure", () => {
  const stale = new TypeError(
    "Failed to fetch dynamically imported module: https://16tools.dilip2882.com/assets/meta-BSXLVkMt.js",
  );

  expect(isLoadFailure(stale)).toBe(true);
  expect(isLoadFailure(new Error("Importing a module script failed."))).toBe(true);
});

test("an ordinary tool error is not a load failure", () => {
  expect(isLoadFailure(new Error("This PDF is password protected"))).toBe(false);
});
