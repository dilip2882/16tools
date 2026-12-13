// Links every `.agents/skills/<name>` into `.claude/skills/<name>`, so `.agents/skills` stays
// the only copy. Junctions on Windows (no admin rights needed), relative symlinks elsewhere.
// Runs from `prepare` on every install; safe to re-run.
import { lstatSync, mkdirSync, readdirSync, rmSync, symlinkSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));
const source = join(root, ".agents/skills");
const target = join(root, ".claude/skills");
const isWindows = process.platform === "win32";

// Unlink a link without following it into `.agents/skills`; only a real (copied) folder is
// removed recursively.
function remove(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (!stat) return;
  if (stat.isSymbolicLink()) unlinkSync(path);
  else rmSync(path, { recursive: true, force: true });
}

mkdirSync(target, { recursive: true });

const skills = readdirSync(source, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name);

for (const name of skills) {
  const link = join(target, name);
  remove(link);
  symlinkSync(
    isWindows ? join(source, name) : join("../../.agents/skills", name),
    link,
    isWindows ? "junction" : "dir",
  );
}

for (const name of readdirSync(target)) {
  if (!skills.includes(name)) remove(join(target, name));
}
