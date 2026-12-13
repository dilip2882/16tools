import { configDefaults, defineConfig, lazyPlugins } from "vite-plus";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";

import { lintConfig } from "./lint/config";
import { prerenderPages } from "./src/catalog/paths";
import { OUTDIR, PROJECT_DIR, compilerConfig, ensureCompiled } from "./src/i18n/scripts/ensure.mjs";
import { SITE } from "./src/site";

// The whole site is static: every route is prerendered to `dist/client/**/index.html` and
// Cloudflare serves that folder as an assets-only Worker (`wrangler.jsonc`, no `main`), so no
// request ever runs Worker code. Tools work on the user's device; nothing here may need a server.
// Lint, type-check and tests read the generated Paraglide modules before any build runs.
await ensureCompiled();
const paraglideOptions = { ...(await compilerConfig()), project: PROJECT_DIR, outdir: OUTDIR };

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
      // Generated: the catalogue by src/catalog/kit.test.ts, the kit stylesheet by kit-import.mjs.
      "src/catalog/kit.json",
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
    // Worker threads get a deeper stack than forked processes on Node 26, which json-formatter's
    // deep-nesting test needs; `src/lib/growth.ts` times each thread's own CPU.
    pool: "threads",
    // The imported OpenJellyKit suite is written against its own 15 s default (its vitest.config).
    testTimeout: 15_000,
  },
  staged: {
    "*.{js,ts,jsx,tsx,json,jsonc,css,md}": "vp check --fix",
  },
  resolve: { tsconfigPaths: true },
  plugins: lazyPlugins(() => [
    devtools(),
    paraglideVitePlugin(paraglideOptions),
    tailwindcss(),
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
      },
      sitemap: { enabled: true, host: SITE.origin },
    }),
    viteReact({ compiler: true }),
  ]),
});
