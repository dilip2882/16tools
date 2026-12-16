import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vite-plus/test";

const root = process.cwd();
const source = (path: string) => readFileSync(join(root, path), "utf8");

test("the home chat app and agent modules stay in lazy chunks", () => {
  const page = source("src/components/catalog/home-page.tsx");
  const shell = source("src/components/chat/composer-shell.tsx");

  expect(page).toContain("composer-shell");
  expect(page).not.toContain("chat-app");
  expect(page).not.toContain("#/agent");

  expect(shell).toContain('import("./chat-app")');
  expect(shell).not.toContain("#/agent");
  expect(shell).not.toContain("settings-sheet");
  expect(shell).not.toContain("#/ui/");
});

test("chat settings are imported only from the lazy chat app", () => {
  const shell = source("src/components/chat/composer-shell.tsx");
  const app = source("src/components/chat/chat-app.tsx");
  expect(shell).not.toContain("settings-sheet");
  expect(app).toContain('import("./settings-sheet")');
  expect(app).not.toContain("@tanstack/react-router");
});
