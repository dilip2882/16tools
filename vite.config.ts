import { configDefaults, defineConfig, lazyPlugins } from "vite-plus";
import { devtools } from "@tanstack/devtools-vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { paraglideVitePlugin } from "@inlang/paraglide-js";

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
      ".internal/**",
      // Vendored skills stay byte-for-byte upstream (pinned in skills-lock.json).
      ".agents/skills/ui-sdk/**",
      ".agents/skills/shadcn/**",
      ".agents/skills/vercel-*/**",
      ".agents/skills/web-design-guidelines/**",
    ],
  },
  lint: {
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
    rules: { "vite-plus/prefer-vite-plus-imports": "error" },
    options: { typeAware: true, typeCheck: true },
    ignorePatterns: [
      "dist/**",
      "src/routeTree.gen.ts",
      "src/i18n/paraglide/**",
      ".internal/**",
      ".agents/**",
    ],
  },
  // `.internal/` holds reference clones whose suites are not ours to run.
  test: { exclude: [...configDefaults.exclude, ".internal/**", ".agents/**"] },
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
    viteReact(),
  ]),
});
