// Writes src/content/licences.json for the /licences/ page: every runtime dependency with the
// version and licence installed in node_modules, and THIRD_PARTY_NOTICES.md. Run after changing
// dependencies or the notices:
//   node scripts/make-licences.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

// `license` is an SPDX string, or `{ type }` in old packages; `licenses` is older still.
function licenceOf(meta) {
  return (
    meta.license?.type ??
    meta.license ??
    meta.licenses?.map((entry) => entry.type).join(" OR ") ??
    "See package"
  );
}

const packages = Object.keys(pkg.dependencies ?? {})
  .toSorted((a, b) => a.localeCompare(b))
  .map((name) => {
    const meta = JSON.parse(readFileSync(join(root, "node_modules", name, "package.json"), "utf8"));
    return { name, version: meta.version, licence: licenceOf(meta) };
  });

const notices = readFileSync(join(root, "THIRD_PARTY_NOTICES.md"), "utf8").replaceAll("\r\n", "\n");
const out = join(root, "src", "content", "licences.json");
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, `${JSON.stringify({ packages, notices }, null, 2)}\n`);
console.log(`${packages.length} packages -> ${out}`);
