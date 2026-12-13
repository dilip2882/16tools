// Prints `name@version` for the packages OpenJellyKit's pnpm lockfile pins, skipping those our
// package.json already has, so `bun add --exact $(node scripts/kit-versions.mjs a b c)` works.
//
//   node scripts/kit-versions.mjs <package>... [--dev]
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const lock = readFileSync(
  `${root}.internal/reference/openjellykit/pnpm-lock.yaml`,
  "utf8",
).replaceAll("\r\n", "\n");
const ours = JSON.parse(readFileSync(`${root}package.json`, "utf8"));
const have = new Set([
  ...Object.keys(ours.dependencies ?? {}),
  ...Object.keys(ours.devDependencies ?? {}),
]);

const names = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
const out = [];
for (const name of names) {
  if (have.has(name)) continue;
  const key = name.startsWith("@") ? `'${name}'` : name;
  const block = new RegExp(
    `\\n {6}${key.replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&")}:\\n {8}specifier: [^\\n]+\\n {8}version: ([^\\s(]+)`,
  );
  const match = block.exec(lock);
  if (match) out.push(`${name}@${match[1]}`);
  else console.error(`not pinned upstream: ${name}`);
}
console.log(out.join(" "));
