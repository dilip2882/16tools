// Loads the built site (dist/client) in the installed Chrome and checks what unit tests cannot:
//   node scripts/browser-check.mjs layout [width]   every page: no horizontal overflow, no page error
//   node scripts/browser-check.mjs a11y [path...]   axe in light and dark; default: every non-tool page
//                                                   plus one tool per category
// Build first (`bun run build`). Chrome comes from the system (playwright-core downloads nothing);
// set CHROME_PATH to use another Chromium.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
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

const [mode, ...rest] = process.argv.slice(2);
const ok =
  mode === "layout"
    ? await layout(Number(rest[0] ?? 390))
    : mode === "a11y"
      ? await a11y(rest)
      : (console.error("usage: browser-check.mjs layout [width] | a11y [path...]"), false);
process.exitCode = ok ? 0 : 1;
