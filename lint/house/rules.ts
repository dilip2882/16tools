import { defineRule, type ESTree } from "vite-plus/lint/plugins";

import { trackReactImports } from "./react-imports.ts";

// Ported from the owner's edtech repo (`tools/vite-plus/oxlint/unnamed`), minus the rules that
// only fit its server-backed app. `noNetwork` is ours: the browser-only privacy rule as a check.

const MEMO_HOOKS = new Set(["useMemo", "useCallback"]);
const EFFECT_HOOKS = new Set(["useEffect", "useLayoutEffect", "useInsertionEffect"]);

/** More bound names than this in one object pattern is "overzealous". */
const MAX_DESTRUCTURED = 5;

/** The React Compiler (`viteReact({ compiler: true })`) memoizes, so manual memoization is noise. */
export const noManualMemoizationRule = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: "Disallow useMemo and useCallback; the React Compiler memoizes." },
    messages: {
      banned:
        "`{{hook}}` is not needed: the React Compiler memoizes this for you. Compute the value inline or pass the function directly.",
    },
  },
  create(context) {
    const react = trackReactImports(MEMO_HOOKS);

    return {
      ImportDeclaration: react.onImport,
      CallExpression(node) {
        const hook = react.reactCallee(node);
        if (hook) context.report({ node: node.callee, messageId: "banned", data: { hook } });
      },
    };
  },
});

/**
 * An effect synchronises with a system outside React (a subscription, a timer, a DOM API). That
 * belongs in one named hook in `src/ui` or `src/lib`; a page or a tool calls the hook.
 */
export const noEffectHooksRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow effect hooks in pages, components and tools." },
    messages: {
      banned:
        "`{{hook}}` is not allowed here. Derive the value in render, do the work in the event handler, or reset state with a `key`. An effect that syncs with an external system goes in one named hook under `src/ui` or `src/lib` (react.dev/learn/you-might-not-need-an-effect).",
    },
  },
  create(context) {
    const react = trackReactImports(EFFECT_HOOKS);

    return {
      ImportDeclaration: react.onImport,
      CallExpression(node) {
        const hook = react.reactCallee(node);
        if (hook) context.report({ node: node.callee, messageId: "banned", data: { hook } });
      },
    };
  },
});

function isAsConst(node: ESTree.TSAsExpression): boolean {
  const type = node.typeAnnotation;
  return (
    type.type === "TSTypeReference" &&
    type.typeName.type === "Identifier" &&
    type.typeName.name === "const"
  );
}

/** `x as T` and `<T>x` outside tests; `as const` and `satisfies` stay allowed. */
export const noTypeAssertionRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow type assertions outside tests." },
    messages: {
      banned:
        "Type assertions are not allowed outside tests. Narrow with a type guard, parse at the boundary, or fix the type at its source. A justified exception needs `// SAFETY:` and an entry in the lint config's allow-list.",
    },
  },
  create(context) {
    return {
      TSAsExpression(node) {
        if (!isAsConst(node)) context.report({ node, messageId: "banned" });
      },
      TSTypeAssertion(node) {
        context.report({ node, messageId: "banned" });
      },
    };
  },
});

/** Unpacking many fields loses where each came from; keep `entity.field` at the use site. */
export const noOverzealousDestructuringRule = defineRule({
  meta: {
    type: "suggestion",
    docs: { description: `Disallow destructuring more than ${MAX_DESTRUCTURED} names at once.` },
    messages: {
      tooMany:
        "This destructures {{count}} names (more than {{max}}). Keep the object and read `object.field` where it is used, so each value's origin stays visible.",
      split:
        "`{{name}}` is destructured {{count}} names in total across several patterns in this block (more than {{max}}). Splitting a pattern does not help: read `{{name}}.field` where it is used.",
    },
  },
  create(context) {
    // Names taken so far from each identifier, per enclosing block.
    const taken = new Map<ESTree.Node, Map<string, number>>();
    return {
      VariableDeclarator(node) {
        if (node.id.type !== "ObjectPattern" || node.init?.type !== "Identifier") return;
        const block = node.parent.parent;
        if (!block) return;
        const counts = taken.get(block) ?? new Map<string, number>();
        taken.set(block, counts);
        const name = node.init.name;
        const own = node.id.properties.length;
        const total = (counts.get(name) ?? 0) + own;
        counts.set(name, total);
        if (total > MAX_DESTRUCTURED && own <= MAX_DESTRUCTURED) {
          context.report({
            node: node.id,
            messageId: "split",
            data: { name, count: String(total), max: String(MAX_DESTRUCTURED) },
          });
        }
      },
      ObjectPattern(node) {
        const count = node.properties.length;
        if (count > MAX_DESTRUCTURED) {
          context.report({
            node,
            messageId: "tooMany",
            data: { count: String(count), max: String(MAX_DESTRUCTURED) },
          });
        }
      },
    };
  },
});

const NETWORK_CALLS = new Set(["fetch"]);
const NETWORK_CONSTRUCTORS = new Set(["XMLHttpRequest", "WebSocket", "EventSource"]);
const GLOBAL_OBJECTS = new Set(["window", "globalThis", "self"]);

function globalName(node: ESTree.Expression): string | null {
  if (node.type === "Identifier") return node.name;
  if (
    node.type === "MemberExpression" &&
    node.object.type === "Identifier" &&
    GLOBAL_OBJECTS.has(node.object.name) &&
    node.property.type === "Identifier"
  ) {
    return node.property.name;
  }
  return null;
}

/**
 * Tools run on the user's device and never send what they process anywhere (browser-only rule).
 * UI and tool code may not open a network channel; engine payload loading goes through the one
 * reviewed loader in `src/engines/`.
 */
export const noNetworkRule = defineRule({
  meta: {
    type: "problem",
    docs: { description: "Disallow network APIs in UI and tool code." },
    messages: {
      banned:
        "`{{api}}` is not allowed here: tools never send user data anywhere (.agents/rules/browser-only.md). Engine payloads load through the reviewed loader in src/engines/.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (node.callee.type === "Super") return;
        const name = globalName(node.callee);
        if (name && NETWORK_CALLS.has(name)) {
          context.report({ node: node.callee, messageId: "banned", data: { api: name } });
        }
        if (
          node.callee.type === "MemberExpression" &&
          node.callee.object.type === "Identifier" &&
          node.callee.object.name === "navigator" &&
          node.callee.property.type === "Identifier" &&
          node.callee.property.name === "sendBeacon"
        ) {
          context.report({
            node: node.callee,
            messageId: "banned",
            data: { api: "navigator.sendBeacon" },
          });
        }
      },
      NewExpression(node) {
        const name = globalName(node.callee);
        if (name && NETWORK_CONSTRUCTORS.has(name)) {
          context.report({ node: node.callee, messageId: "banned", data: { api: name } });
        }
      },
    };
  },
});
