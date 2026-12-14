// Reports the functions the React Compiler skips (it does so silently in the build). Code in a
// skipped function is not memoized, so its manual useMemo/useCallback/memo still does work.
// Usage: node scripts/compiler-check.mjs <file.tsx>...   Exits 1 when any file has a diagnostic.
import { readFileSync } from "node:fs";

import { transform } from "oxc-transform-react";

let skipped = 0;
for (const file of process.argv.slice(2)) {
  const result = await transform(file, readFileSync(file, "utf8"), {
    jsx: { runtime: "automatic" },
    reactCompiler: { reportDiagnostics: true },
  });
  if (result.errors.length === 0) {
    process.stdout.write(`ok       ${file}\n`);
    continue;
  }
  skipped += 1;
  process.stdout.write(`skipped  ${file}\n`);
  for (const error of result.errors) {
    process.stdout.write(`  ${error.message}\n${error.codeframe ?? ""}\n`);
  }
}
if (skipped > 0) process.exit(1);
