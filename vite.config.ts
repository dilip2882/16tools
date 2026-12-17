import { availableParallelism } from "node:os";

import { configDefaults, defineConfig, lazyPlugins, type Plugin } from "vite-plus";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";

import { lintConfig } from "./lint/config";
import { ONNX_WASM_URLS } from "./src/engines/transformers-runtime/runtime";
import { TOOLS } from "./src/catalog";
import { prerenderPages } from "./src/catalog/paths";
import { llmsFullTxt, llmsTxt, toolMarkdown } from "./src/seo/llms";
import { OUTDIR, PROJECT_DIR, compilerConfig, ensureCompiled } from "./src/i18n/scripts/ensure.mjs";
import { SITE } from "./src/site";

// The whole site is static: every route is prerendered to `dist/client/**/index.html` and
// Cloudflare serves that folder as an assets-only Worker (`wrangler.jsonc`, no `main`), so no
// request ever runs Worker code. Tools work on the user's device; nothing here may need a server.
// Lint, type-check and tests read the generated Paraglide modules before any build runs.
await ensureCompiled();
const paraglideOptions = { ...(await compilerConfig()), project: PROJECT_DIR, outdir: OUTDIR };

// Pages prerendered at once. The default matches TanStack's (one per CPU); set
// PRERENDER_CONCURRENCY=1 where an antivirus kills a busy build (exit code 5 on Windows).
const PRERENDER_CONCURRENCY = Number(process.env.PRERENDER_CONCURRENCY) || availableParallelism();

// ONNX Runtime Web's bundle keeps a fallback `new URL("ort-wasm-...wasm", import.meta.url)`, which
// Vite would copy into dist/assets even though the worker sets wasmPaths to the pinned jsDelivr URL.
// That wasm is 25.6 MiB, over Cloudflare's 25 MiB limit, so point the fallback at jsDelivr too.
function onnxWasmFallbackPlugin(): Plugin {
  const fallback =
    /new URL\((["`])ort-wasm-simd-threaded\.asyncify\.wasm\1,\s*import\.meta\.url\)\.href/g;
  return {
    name: "16tools:onnx-wasm-url",
    enforce: "pre",
    transform(code, id) {
      if (
        !id.includes("onnxruntime-web") ||
        !code.includes("ort-wasm-simd-threaded.asyncify.wasm")
      ) {
        return null;
      }
      const replaced = code.replaceAll(fallback, JSON.stringify(ONNX_WASM_URLS.wasm));
      return replaced === code ? null : { code: replaced, map: null };
    },
  };
}

/** Emits `/llms.txt`, `/llms-full.txt` and every tool's `/tools/<slug>/index.md`, so none of them
 * can list a tool the site lacks. */
function llmsTxtPlugin(): Plugin {
  return {
    name: "16tools:llms",
    apply: "build",
    applyToEnvironment: (environment) => environment.name === "client",
    generateBundle() {
      this.emitFile({
        type: "asset",
        fileName: "llms.txt",
        source: llmsTxt(SITE.origin, SITE.name),
      });
      this.emitFile({
        type: "asset",
        fileName: "llms-full.txt",
        source: llmsFullTxt(SITE.origin, SITE.name),
      });
      for (const tool of TOOLS) {
        this.emitFile({
          type: "asset",
          fileName: `tools/${tool.slug}/index.md`,
          source: toolMarkdown(SITE.origin, tool),
        });
      }
    },
  };
}

export default defineConfig({
  build: { target: "baseline-widely-available" },
  fmt: {
    ignorePatterns: [
      "dist/**",
      ".tanstack/**",
      ".wrangler/**",
      "src/routeTree.gen.ts",
      "src/i18n/paraglide/**",
      "src/i18n/project.inlang/cache/**",
      // shadcn registry (ui-sdk-mira) code, written by `shadcn add`; kept byte-for-byte.
      "src/components/ui/**",
      // OpenJellyKit tool layer (MIT), copied byte for byte by `scripts/kit-import.mjs` so upstream
      // fixes can be re-imported. Checked by tsc, its own tests and the CSP, not by our style rules.
      "src/content/**",
      "src/engines/**",
      "src/lib/**",
      "src/shells/**",
      "src/strings/**",
      "src/tools/*/*/**",
      "src/ui/**",
      // Generated: the catalogue and file-routes by src/catalog/kit.test.ts, the kit stylesheet by kit-import.mjs.
      "src/catalog/kit.json",
      "src/catalog/file-routes.json",
      "src/catalog/kit-copy.json",
      "src/styles/kit.css",
      ".internal/**",
      // Vendored skills stay byte-for-byte upstream (pinned in skills-lock.json).
      ".agents/skills/ui-sdk/**",
      ".agents/skills/shadcn/**",
      ".agents/skills/vercel-*/**",
      ".agents/skills/web-design-guidelines/**",
    ],
  },
  lint: lintConfig,
  // `.internal/` holds reference clones whose suites are not ours to run.
  test: {
    exclude: [...configDefaults.exclude, ".internal/**", ".agents/**"],
    // Imported tools assert speed on very large inputs (e.g. "under 5 s"); with every file running
    // in parallel the machine is saturated, so a timing failure gets two more tries.
    retry: 2,
    // Forked processes, as upstream runs them: tests that set `process.env.TZ` only work there.
    // Windows gives a process a 1 MB main stack; json-formatter's deep-nesting test needs more.
    pool: "forks",
    execArgv: ["--stack-size=3900"],
    // The imported OpenJellyKit suite is written against its own 15 s default (its vitest.config).
    testTimeout: 15_000,
  },
  staged: {
    "*.{js,ts,jsx,tsx,json,jsonc,css,md}": "vp check --fix",
  },
  resolve: { tsconfigPaths: true },
  worker: {
    plugins: () => [onnxWasmFallbackPlugin()],
  },
  plugins: lazyPlugins(() => [
    onnxWasmFallbackPlugin(),
    devtools(),
    paraglideVitePlugin(paraglideOptions),
    tailwindcss(),
    llmsTxtPlugin(),
    tanstackStart({
      pages: [
        ...prerenderPages(),
        { path: "/404", sitemap: { exclude: true }, prerender: { outputPath: "/404.html" } },
      ],
      prerender: {
        enabled: true,
        autoSubfolderIndex: true,
        crawlLinks: true,
        failOnError: true,
        concurrency: PRERENDER_CONCURRENCY,
      },
      sitemap: { enabled: true, host: SITE.origin },
    }),
    viteReact({ compiler: true }),
  ]),
});
