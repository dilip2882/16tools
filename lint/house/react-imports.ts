import type { ESTree } from "vite-plus/lint/plugins";

/**
 * Tracks which local names refer to React exports in one file: named imports
 * (`import { useState as useLocal } from "react"`) and namespace or default
 * imports (`import * as React from "react"`, so `React.useState`). Calls are
 * matched by what they resolve to, so an unrelated local `useState` is not
 * flagged.
 */
export function trackReactImports(watched: ReadonlySet<string>) {
  const named = new Map<string, string>();
  const namespaces = new Set<string>();

  return {
    // Arrow properties: rules pass `onImport` straight to the visitor map.
    onImport: (node: ESTree.ImportDeclaration) => {
      if (node.source.value !== "react") return;

      for (const specifier of node.specifiers) {
        if (
          specifier.type === "ImportNamespaceSpecifier" ||
          specifier.type === "ImportDefaultSpecifier"
        ) {
          namespaces.add(specifier.local.name);
          continue;
        }
        if (specifier.imported.type !== "Identifier") continue;
        if (watched.has(specifier.imported.name)) {
          named.set(specifier.local.name, specifier.imported.name);
        }
      }
    },

    /** The React export a call targets, or `null` when it is not a watched React export. */
    reactCallee: (node: ESTree.CallExpression): string | null => {
      const callee = node.callee;
      if (callee.type === "Identifier") return named.get(callee.name) ?? null;
      if (
        callee.type === "MemberExpression" &&
        callee.object.type === "Identifier" &&
        namespaces.has(callee.object.name) &&
        callee.property.type === "Identifier" &&
        watched.has(callee.property.name)
      ) {
        return callee.property.name;
      }

      return null;
    },
  };
}
