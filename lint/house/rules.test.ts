import { RuleTester } from "vite-plus/lint/plugins-dev";
import { describe, test } from "vite-plus/test";

import {
  noEffectHooksRule,
  noManualMemoizationRule,
  noNetworkRule,
  noOverzealousDestructuringRule,
  noTypeAssertionRule,
} from "./rules.ts";

RuleTester.describe = describe;
RuleTester.it = test;

const tester = new RuleTester({ languageOptions: { parserOptions: { lang: "tsx" } } });

tester.run("no-manual-memoization", noManualMemoizationRule, {
  valid: ['import { use } from "react"; use(promise);'],
  invalid: [
    {
      code: 'import { useMemo, useCallback } from "react"; useMemo(() => 1, []); useCallback(() => {}, []);',
      errors: [{ messageId: "banned" }, { messageId: "banned" }],
    },
  ],
});

tester.run("no-type-assertion", noTypeAssertionRule, {
  valid: [
    "const modes = ['a', 'b'] as const;",
    "const config = { a: 1 } satisfies Record<string, number>;",
  ],
  invalid: [
    { code: "const user = value as User;", errors: [{ messageId: "banned" }] },
    {
      code: "const user = <User>value;",
      languageOptions: { parserOptions: { lang: "ts" } },
      errors: [{ messageId: "banned" }],
    },
  ],
});

tester.run("no-overzealous-destructuring", noOverzealousDestructuringRule, {
  valid: [
    "const { id, title, url, tags, status } = bookmark;",
    "const { id, title, url } = bookmark; function f() { const { tags, status, createdAt } = bookmark; }",
    "const { a, b, c } = one; const { d, e, f } = two;",
  ],
  invalid: [
    {
      code: "const { id, title, url, tags, status, createdAt } = bookmark;",
      errors: [{ messageId: "tooMany" }],
    },
    {
      code: "const { id, title, url } = bookmark; const { tags, status, createdAt } = bookmark;",
      errors: [{ messageId: "split" }],
    },
  ],
});

tester.run("no-network", noNetworkRule, {
  valid: ["client.get({});", "const fetchRows = () => rows; fetchRows();", "new Worker(url);"],
  invalid: [
    { code: "fetch('/api');", errors: [{ messageId: "banned" }] },
    { code: "window.fetch('/api');", errors: [{ messageId: "banned" }] },
    { code: "globalThis.fetch(url);", errors: [{ messageId: "banned" }] },
    { code: "new XMLHttpRequest();", errors: [{ messageId: "banned" }] },
    { code: "new WebSocket(url);", errors: [{ messageId: "banned" }] },
    { code: "new EventSource(url);", errors: [{ messageId: "banned" }] },
    { code: "navigator.sendBeacon(url, data);", errors: [{ messageId: "banned" }] },
  ],
});

tester.run("no-effect-hooks", noEffectHooksRule, {
  valid: ['import { useState } from "react"; useState(0);', "function useEffect() {} useEffect();"],
  invalid: [
    {
      code: 'import { useEffect, useLayoutEffect } from "react"; useEffect(() => {}); useLayoutEffect(() => {});',
      errors: [{ messageId: "banned" }, { messageId: "banned" }],
    },
    {
      code: 'import * as React from "react"; React.useEffect(() => {});',
      errors: [{ messageId: "banned" }],
    },
  ],
});
