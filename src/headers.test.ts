import { readFileSync } from "node:fs";
import { join } from "node:path";

import { expect, test } from "vite-plus/test";

const root = process.cwd();
const headers = readFileSync(join(root, "public", "_headers"), "utf8");

// Pull the indented header lines that belong to the `/*` path block.
function globalBlock(): string {
  const lines = headers.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === "/*");
  if (start === -1) throw new Error("Missing /* block in public/_headers");
  const collected: string[] = [];
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line === undefined) break;
    if (line.trim() === "") break;
    if (!/^\s/.test(line)) break;
    collected.push(line.trim());
  }
  return collected.join("\n");
}

function header(name: string): string {
  const match = globalBlock().match(new RegExp(`^${name}:\\s*(.*)$`, "m"));
  if (!match || !match[1]) throw new Error(`Missing ${name} in /* block`);
  return match[1].trim();
}

test("CSP lets connect-src reach the visitor's chosen AI provider and loopback servers", () => {
  const csp = header("Content-Security-Policy");
  const connectSrc = csp.match(/connect-src[^;]*/)?.[0] ?? "";

  expect(connectSrc).toBe(
    "connect-src 'self' blob: data: https: http://localhost:* http://127.0.0.1:*",
  );
});

test("CSP sets object-src to 'none'", () => {
  const csp = header("Content-Security-Policy");
  expect(csp).toContain("object-src 'none'");
});

test("CSP sets frame-ancestors to 'none'", () => {
  const csp = header("Content-Security-Policy");
  expect(csp).toContain("frame-ancestors 'none'");
});

test("HSTS is present", () => {
  expect(header("Strict-Transport-Security")).toContain("max-age=31536000");
});
