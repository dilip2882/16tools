// Loads the built site (dist/client) in the installed Chrome and checks what unit tests cannot:
//   node scripts/browser-check.mjs layout [width]   every page: no horizontal overflow, no page error
//   node scripts/browser-check.mjs a11y [path...]   axe in light and dark; default: every non-tool page
//                                                   plus a sample of tools
//   node scripts/browser-check.mjs flows            favourites, recent tools, and opening a file from home
//   node scripts/browser-check.mjs heights [slug...] writes src/catalog/tool-heights.json: each tool's
//                                                   first-render height at 390 and 1280 px, which
//                                                   sizes its loading placeholder (rerun after
//                                                   changing a tool's first screen); with slugs,
//                                                   measures only those and keeps the rest
// Build first (`bun run build`). Chrome comes from the system (playwright-core downloads nothing);
// set CHROME_PATH to use another Chromium.
import { createServer } from "node:http";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";

const root = join(import.meta.dirname, "..", "dist", "client");
const TYPES = new Map([
  [".html", "text/html"],
  [".js", "text/javascript"],
  [".css", "text/css"],
  [".json", "application/json"],
  [".svg", "image/svg+xml"],
  [".png", "image/png"],
  [".wasm", "application/wasm"],
  [".woff2", "font/woff2"],
]);

async function resolveFile(url) {
  const path = join(root, decodeURIComponent(new URL(url, "http://x").pathname));
  const info = await stat(path);
  return info.isDirectory() ? join(path, "index.html") : path;
}

function serve() {
  const server = createServer((request, response) => {
    resolveFile(request.url ?? "/")
      .then(async (path) => {
        response.writeHead(200, {
          "content-type": TYPES.get(extname(path)) ?? "application/octet-stream",
        });
        response.end(await readFile(path));
      })
      // Like Cloudflare's `not_found_handling: "404-page"`.
      .catch(async () => {
        response.writeHead(404, { "content-type": "text/html" });
        response.end(await readFile(join(root, "404.html")));
      });
  });
  return new Promise((done) => {
    server.listen(0, () => {
      const { port } = server.address();
      done({ origin: `http://localhost:${port}`, close: () => server.close() });
    });
  });
}

/** Every prerendered path, from the sitemap the build wrote. */
async function sitePaths() {
  const xml = await readFile(join(root, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
}

async function launch() {
  return process.env.CHROME_PATH
    ? chromium.launch({ executablePath: process.env.CHROME_PATH })
    : chromium.launch({ channel: "chrome" });
}

/** Runs `work` over `items`, `size` at a time. */
async function pool(items, size, work) {
  const queue = [...items];
  await Promise.all(
    Array.from({ length: size }, async () => {
      for (let item = queue.shift(); item !== undefined; item = queue.shift()) await work(item);
    }),
  );
}

// Unknown paths get 404.html; each must hydrate without a mismatch, whichever route they resemble.
const UNKNOWN = ["/no-such-page/", "/tools/no-such-tool/", "/pdf/no-such-page/"];

async function layout(width) {
  const paths = [...(await sitePaths()), ...UNKNOWN];
  const site = await serve();
  const browser = await launch();
  const problems = [];
  await pool(paths, 6, async (path) => {
    const page = await browser.newPage({ viewport: { width, height: 844 } });
    const errors = [];
    page.on("pageerror", (error) => errors.push(String(error).slice(0, 160)));
    page.on("console", (message) => {
      if (message.type() === "error" && !message.text().startsWith("Failed to load resource")) {
        errors.push(message.text().slice(0, 160));
      }
    });
    try {
      await page.goto(site.origin + path, { waitUntil: "load", timeout: 20_000 });
      await page
        .waitForSelector("[data-tool] :not([data-skeleton])", { timeout: 8000 })
        .catch(() => {});
      await page.waitForTimeout(800);
      const over = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      // A clamped text box stretched by its grid or flex parent shows part of the next line.
      const stretched = await page.evaluate(
        () =>
          [...document.querySelectorAll('[class*="line-clamp-"]')].filter((element) => {
            const style = getComputedStyle(element);
            const lines = Number(style.webkitLineClamp);
            const box = element.getBoundingClientRect().height;
            return lines > 0 && box > lines * Number.parseFloat(style.lineHeight) + 1;
          }).length,
      );
      if (stretched > 0) errors.push(`${stretched} clamped text boxes show a cut-off line`);
      // A control wider than its column draws over its neighbour without overflowing the page.
      const spilled = await page.evaluate(() =>
        [...document.querySelectorAll("[data-tool] *")].flatMap((element) => {
          // A `display: contents` wrapper draws no box: measure against the box it sits in.
          let parent = element.parentElement;
          while (parent && getComputedStyle(parent).display === "contents") {
            parent = parent.parentElement;
          }
          const style = getComputedStyle(element);
          if (!parent || getComputedStyle(parent).overflowX !== "visible") return [];
          if (style.position === "absolute" || style.position === "fixed") return [];
          if (style.transform !== "none" || element.closest("svg")) return [];
          if (Number.parseFloat(style.marginLeft) < 0 || Number.parseFloat(style.marginRight) < 0) {
            return [];
          }
          const box = element.getBoundingClientRect();
          const room = parent.getBoundingClientRect();
          const out = box.width > 0 && (box.right > room.right + 2 || box.left < room.left - 2);
          return out ? [(element.textContent ?? "").trim().slice(0, 30)] : [];
        }),
      );
      if (spilled.length > 0) errors.push(`spills out of its column: ${spilled.join(" / ")}`);
      if (over > 1 || errors.length > 0) problems.push({ path, over, errors });
    } catch (error) {
      problems.push({ path, over: 0, errors: [String(error).slice(0, 160)] });
    }
    await page.close();
  });
  await browser.close();
  site.close();
  console.log(`layout: ${paths.length} pages at ${width}px, ${problems.length} with problems`);
  for (const problem of problems) {
    console.log(`  ${problem.path} overflow ${problem.over}px ${problem.errors.join(" | ")}`);
  }
  return problems.length === 0;
}

async function defaultA11yPaths() {
  const paths = await sitePaths();
  const pages = paths.filter((path) => !path.startsWith("/tools/") || path === "/tools/");
  const tools = paths.filter((path) => path.startsWith("/tools/") && path !== "/tools/");
  // One tool per category page link would need the catalogue; every 60th tool spreads the sample.
  return [...pages, ...tools.filter((_, index) => index % 60 === 0)];
}

async function a11y(requested) {
  const paths = requested.length > 0 ? requested : await defaultA11yPaths();
  const axe = await readFile(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8");
  const site = await serve();
  const browser = await launch();
  let failed = 0;
  for (const colorScheme of ["light", "dark"]) {
    await pool(paths, 4, async (path) => {
      const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme });
      await page.goto(site.origin + path, { waitUntil: "networkidle" });
      await page.waitForTimeout(800);
      await page.addScriptTag({ content: axe });
      const violations = await page.evaluate(async () =>
        (await globalThis.axe.run(document, { resultTypes: ["violations"] })).violations.map(
          (violation) =>
            `${violation.impact} ${violation.id} x${violation.nodes.length}: ${violation.nodes[0].target.join(" ")}`,
        ),
      );
      if (violations.length > 0) {
        failed += 1;
        console.log(`  ${colorScheme} ${path}\n    ${violations.join("\n    ")}`);
      }
      await page.close();
    });
  }
  await browser.close();
  site.close();
  console.log(`a11y: ${paths.length} pages x 2 schemes, ${failed} with violations`);
  return failed === 0;
}

// Taller than any phone or laptop viewport: growth past it moves nothing on screen.
const MAX_RESERVED = 1000;

async function measure(browser, origin, path, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  await page.goto(origin + path, { waitUntil: "networkidle" });
  await page.waitForSelector('[data-tool] [aria-busy="true"]', { state: "detached" });
  await page.waitForTimeout(400);
  const height = await page.evaluate(
    () => document.querySelector("[data-tool]")?.getBoundingClientRect().height ?? 0,
  );
  await page.close();
  return Math.min(Math.round(height), MAX_RESERVED);
}

async function heights(slugs) {
  const out = join(import.meta.dirname, "..", "src", "catalog", "tool-heights.json");
  const only = new Set(slugs);
  const tools = (await sitePaths()).filter(
    (path) => /^\/tools\/[^/]+\/$/.test(path) && (only.size === 0 || only.has(path.split("/")[2])),
  );
  const site = await serve();
  const browser = await launch();
  const kept = only.size === 0 ? {} : JSON.parse(await readFile(out, "utf8"));
  const sizes = new Map(Object.entries(kept));
  await pool(tools, 6, async (path) => {
    const narrow = await measure(browser, site.origin, path, 390);
    const wide = await measure(browser, site.origin, path, 1280);
    sizes.set(path.split("/")[2], [narrow, wide]);
  });
  await browser.close();
  site.close();
  // One tool per line, as the formatter writes it, so a rerun diffs by tool.
  const lines = [...sizes]
    .toSorted(([a], [b]) => a.localeCompare(b))
    .map(([slug, [narrow, wide]]) => `  "${slug}": [${narrow}, ${wide}]`);
  await writeFile(out, `{\n${lines.join(",\n")}\n}\n`);
  console.log(`heights: ${sizes.size} tools -> ${out}`);
  return true;
}

function expect(condition, message) {
  if (!condition) throw new Error(`flows: ${message}`);
}

/** The features that only exist in a browser: saved tools and the home page file launcher. */
async function flows() {
  const site = await serve();
  const browser = await launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));

  // Favourites and Recent survive a reload and show on home and in the sidebar.
  await page.goto(`${site.origin}/tools/merge-pdf/`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Save", exact: true }).click();
  expect(
    (await page.getByRole("button", { name: "Saved" }).getAttribute("aria-pressed")) === "true",
    "the Save button does not turn into Saved",
  );
  await page.goto(`${site.origin}/tools/word-counter/`, { waitUntil: "networkidle" });
  await page.goto(`${site.origin}/`, { waitUntil: "networkidle" });
  const recent = await page.locator('#recent a[href^="/tools/"]').allTextContents();
  expect(recent.length >= 2, `home shows ${recent.length} recent tools, expected 2`);
  const favorites = await page.locator('#favorites a[href^="/tools/"]').count();
  expect(favorites === 1, `home shows ${favorites} favourites, expected 1`);
  const sidebar = await page.locator("aside nav[aria-label=Favorites] a").count();
  expect(sidebar === 1, `the sidebar shows ${sidebar} favourites, expected 1`);

  // A file chosen on home opens the launcher, and the picked tool receives the file.
  const png = await readFile(join(root, "icon-192.png"));
  await page.setInputFiles("[data-file-input]", {
    name: "photo.png",
    mimeType: "image/png",
    buffer: png,
  });
  const dialog = page.locator("dialog[data-file-launcher]");
  await dialog.waitFor({ state: "visible", timeout: 8000 });
  await dialog.locator("li").first().locator("a,button").first().click();
  await page.waitForURL(/\/tools\//, { timeout: 8000 });
  await page.waitForSelector('[data-tool] [aria-busy="true"]', { state: "detached" });
  await page.waitForTimeout(1500);
  const delivered = (await page.locator("[data-tool]").innerText()).includes("photo.png");
  expect(delivered, `the file did not reach ${page.url()}`);

  // A drop on home after client-side navigation still opens the launcher; Escape closes it.
  await page
    .getByRole("link", { name: /^Home$/ })
    .first()
    .click();
  await page.waitForSelector("[data-file-drop]");
  await page.evaluate(() => {
    const data = new DataTransfer();
    data.items.add(new File(['{"a":1}'], "data.json", { type: "application/json" }));
    globalThis.dispatchEvent(new DragEvent("dragover", { dataTransfer: data, cancelable: true }));
    globalThis.dispatchEvent(new DragEvent("drop", { dataTransfer: data, cancelable: true }));
  });
  await dialog.waitFor({ state: "visible", timeout: 8000 });
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden", timeout: 2000 });

  expect(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  await browser.close();
  site.close();
  console.log("flows: favourites, recent, file launcher and drop all work");
  return true;
}

const MODES = new Map([
  ["layout", () => layout(Number(rest[0] ?? 390))],
  ["a11y", () => a11y(rest)],
  ["flows", () => flows()],
  ["heights", () => heights(rest)],
]);
const [mode = "", ...rest] = process.argv.slice(2);
const run = MODES.get(mode);
if (run) process.exitCode = (await run()) ? 0 : 1;
else {
  console.error(
    "usage: browser-check.mjs layout [width] | a11y [path...] | flows | heights [slug...]",
  );
  process.exitCode = 1;
}
