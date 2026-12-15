import type { OxlintConfig } from "vite-plus/lint";

import { LINT_RATCHET } from "./ratchet-list.ts";

// The lint gate, ported from the owner's edtech repo (`tools/vite-plus/lint.ts`): the ESLint,
// React, React Compiler, TanStack Router, import, promise and unicorn rule sets, the vendored
// anti-slop plugin (MIT, `lint/anti-slop/`) and this repo's house rules (`lint/house/`).
// Every rule is an error except the few marked "warn". Read by `vite.config.ts`.

const UI_CODE = ["src/routes/**", "src/components/**", "src/tools/**", "src/ui/**"];

/** Pages, components and tools; effect hooks live in the primitives under `src/ui` and `src/lib`. */
const FEATURE_CODE = ["src/routes/**", "src/components/**", "src/tools/**"];

/**
 * Sanitisers that match control characters on purpose: file names, XML 1.0 text, PDF strings,
 * terminal escapes, binary sniffing. Their regex literals name the exact ranges, which reads better
 * than building the pattern from char codes (reviewed 2026-12-15). Exact C0/C1 or ASCII sets use
 * \p{Cc} / \p{ASCII} instead and need no entry here.
 */
const CONTROL_CHARACTER_FILTERS = [
  "src/engines/json-tree/index.ts",
  "src/engines/media-container/bytes.ts",
  "src/engines/pdf-compose/fonts.ts",
  "src/engines/pdf-inspect/icc.ts",
  "src/engines/xml-json/index.ts",
  "src/tools/code/code-to-image/logic.test.ts",
  "src/tools/code/code-to-image/logic.ts",
  "src/tools/code/git-branch-name-generator/logic.ts",
  "src/tools/code/html-validator/logic.ts",
  "src/tools/code/string-escaper/logic.ts",
  "src/tools/data/csv-splitter/logic.ts",
  "src/tools/data/xlsx-to-csv/logic.ts",
  "src/tools/design/svg-inspector/logic.ts",
  "src/tools/design/svg-to-react-component/logic.ts",
  "src/tools/files/batch-file-rename/logic.ts",
  "src/tools/files/batch-image-processor/logic.ts",
  "src/tools/files/docx-viewer/logic.ts",
  "src/tools/files/dummy-file-generator/logic.ts",
  "src/tools/files/encrypted-zip-creator/logic.ts",
  "src/tools/files/gzip-tool/logic.ts",
  "src/tools/files/notebook-viewer/logic.ts",
  "src/tools/files/zip-maker/logic.ts",
  "src/tools/image/base64-to-image/logic.ts",
  "src/tools/image/placeholder-image-generator/logic.ts",
  "src/tools/pdf/excel-to-pdf/layout.test.ts",
  "src/tools/pdf/pdf-annotations-exporter/logic.ts",
  "src/tools/pdf/pdf-attachment-extractor/logic.ts",
  "src/tools/pdf/pdf-bookmarks-editor/logic.ts",
  "src/tools/pdf/pdf-editor/logic.ts",
  "src/tools/pdf/pdf-to-docx/logic.test.ts",
  "src/tools/pdf/pdf-to-docx/structure.ts",
  "src/tools/pdf/pdf-to-epub/epub.test.ts",
  "src/tools/pdf/pdf-to-epub/logic.ts",
  "src/tools/pdf/pdf-to-html/logic.ts",
  "src/tools/pdf/pdf-to-markdown/logic.ts",
  "src/tools/pdf/split-pdf-by-bookmarks/logic.ts",
  "src/tools/security/encrypt-file/logic.ts",
  "src/tools/security/key-pair-generator/logic.ts",
  "src/tools/text/epub-to-text/logic.ts",
  "src/tools/text/mail-merge/logic.ts",
  "src/tools/text/text-cleaner/logic.ts",
];

/**
 * Folders where "shape" is the domain word: drawn and clip shapes, PowerPoint and DOCX shapes, crop
 * and frame shapes, tile and word-cloud shapes. `no-shape-in-symbol-names` targets "shape" meaning
 * the structure of data, which these folders do not use it for (reviewed 2026-12-15).
 */
const GEOMETRY_DOMAIN_FOLDERS = [
  "src/engines/audio-effects/**",
  "src/engines/ink-strokes/**",
  "src/engines/page-marks/**",
  "src/engines/pdf-page-geometry/**",
  "src/engines/pptx-slides/**",
  "src/engines/tile-pattern/**",
  "src/tools/business/email-signature-generator/**",
  "src/tools/business/gantt-chart-maker/**",
  "src/tools/calc/circle-calculator/**",
  "src/tools/calc/shape-area-volume/**",
  "src/tools/calc/triangle-calculator/**",
  "src/tools/code/regex-explainer/**",
  "src/tools/data/geojson-viewer/**",
  "src/tools/design/background-generator/**",
  "src/tools/design/clip-path-maker/**",
  "src/tools/design/css-gradient-generator/**",
  "src/tools/design/gradient-text-generator/**",
  "src/tools/design/neumorphism-generator/**",
  "src/tools/design/pattern-generator/**",
  "src/tools/design/svg-viewer/**",
  "src/tools/design/svg-wave-generator/**",
  "src/tools/files/docx-viewer/**",
  "src/tools/image/app-icon-generator/**",
  "src/tools/image/favicon-generator/**",
  "src/tools/image/gif-resizer-optimizer/**",
  "src/tools/image/image-compare/**",
  "src/tools/image/image-cropper/**",
  "src/tools/image/image-resizer/**",
  "src/tools/image/image-to-svg-tracer/**",
  "src/tools/image/photo-collage-maker/**",
  "src/tools/image/polaroid-frame-maker/**",
  "src/tools/image/signature-generator/**",
  "src/tools/image/text-favicon/**",
  "src/tools/media/video-merger/**",
  "src/tools/pdf/add-pdf-margins/**",
  "src/tools/pdf/excel-to-pdf/**",
  "src/tools/pdf/insert-blank-pdf-pages/**",
  "src/tools/pdf/pdf-annotations-exporter/**",
  "src/tools/pdf/pdf-editor/**",
  "src/tools/pdf/pdf-letterhead-overlay/**",
  "src/tools/pdf/pptx-to-pdf/**",
  "src/tools/pdf/resize-pdf-pages/**",
  "src/tools/pdf/sign-pdf/**",
  "src/tools/social/link-in-bio-builder/**",
  "src/tools/social/profile-picture-maker/**",
  "src/tools/social/short-video-safe-zones/**",
  "src/tools/social/social-image-maker/**",
  "src/tools/text/word-cloud-generator/**",
];

/**
 * Files that broke a rule when it was introduced (mostly the imported OpenJellyKit layer), with
 * that rule off for exactly them. A new violation anywhere else fails lint, and the list only
 * shrinks: `node lint/ratchet.mjs --check` fails on a listed file that now passes, `--prune`
 * removes it. Never add a file by hand. `LINT_RATCHET=off` lints without the list.
 */
const ratchetList: Readonly<Record<string, readonly string[]>> = LINT_RATCHET;
const ratchetOverrides =
  process.env.LINT_RATCHET === "off"
    ? []
    : Object.entries(ratchetList).map(([rule, files]) => ({
        // Route folders contain glob syntax (`{-$locale}`, `$slug.tsx`); match it literally.
        files: files.map((file) =>
          file.replaceAll("[", "[[]").replaceAll("{", "[{]").replaceAll("}", "[}]"),
        ),
        rules: { [rule]: "off" as const },
      }));

const LOCALIZED_ROUTER_IMPORTS = {
  name: "@tanstack/react-router",
  importNames: ["Link", "useNavigate", "redirect"],
  message:
    "Use `Link` from `#/i18n/link` so the URL keeps its locale (.agents/rules/i18n.md). Navigation helpers get localized wrappers when first needed.",
};

/** Copy that may appear as a JSX literal; everything else comes from `m.*()` (i18n rule). */
const ALLOWED_LITERALS = ["", " ", "·", " · ", "—", "–", "/", ":", ".", "+", "…", "©", "404"];

export const lintConfig = {
  plugins: [
    "eslint",
    "react",
    "react-perf",
    "jsx-a11y",
    "typescript",
    "import",
    "promise",
    "unicorn",
  ],
  jsPlugins: [
    { name: "react-hooks-js", specifier: "eslint-plugin-react-hooks" },
    // Plugins whose package name contains "/" must be aliased (oxc-project/oxc#14557).
    { name: "eslint-tanstack-router", specifier: "@tanstack/eslint-plugin-router" },
    { name: "anti-slop", specifier: "./lint/anti-slop/index.ts" },
    { name: "house", specifier: "./lint/house/index.ts" },
  ],
  env: { builtin: true, node: true, browser: true },
  options: { typeAware: true, typeCheck: true },
  overrides: [
    {
      // User-facing copy lives in the Paraglide catalogue, never as a JSX literal.
      files: ["src/routes/**/*.tsx", "src/components/**/*.tsx", "src/tools/**/*.tsx"],
      rules: {
        "react/jsx-no-literals": [
          "error",
          {
            noStrings: true,
            ignoreProps: true,
            restrictedAttributes: ["aria-label", "placeholder", "title", "alt", "label"],
            allowedStrings: ALLOWED_LITERALS,
          },
        ],
      },
    },
    {
      files: UI_CODE,
      rules: {
        "house/no-network": "error",
        "no-restricted-imports": ["error", { paths: [LOCALIZED_ROUTER_IMPORTS] }],
      },
    },
    {
      files: FEATURE_CODE,
      rules: { "house/no-effect-hooks": "error" },
    },
    {
      files: ["src/**/*.{ts,tsx}"],
      rules: {
        "house/no-manual-memoization": "error",
        "house/no-type-assertion": "error",
        "house/no-overzealous-destructuring": "error",
      },
    },
    {
      // Ported from edtech's `packages/seo`, where this rule does not apply (it is app-code style);
      // kept close to that copy so a re-sync stays a plain diff.
      files: ["src/seo/tanstack-start/**"],
      rules: { "house/no-overzealous-destructuring": "off" },
    },
    {
      // Tests, plus the reviewed allow-list: each listed file carries a `// SAFETY:` comment at its
      // one assertion (anti-slop still requires that comment). Add a file only after review.
      files: ["**/*.test.ts", "**/*.test.tsx", "src/i18n/link.tsx"],
      rules: { "house/no-type-assertion": "off" },
    },
    {
      files: [
        "**/scripts/**",
        "lint/ratchet.mjs",
        "**/*.test.ts",
        "**/*.test.tsx",
        "vite.config.ts",
      ],
      rules: { "eslint/no-console": "off" },
    },
    {
      files: CONTROL_CHARACTER_FILTERS,
      rules: { "eslint/no-control-regex": "off" },
    },
    {
      files: GEOMETRY_DOMAIN_FOLDERS,
      rules: { "anti-slop/no-shape-in-symbol-names": "off" },
    },
    ...ratchetOverrides,
  ],
  rules: {
    // anti-slop (vendored dmmulroy/anti-slop): reject low-evidence patterns.
    "anti-slop/no-array-filter-map": "error",
    "anti-slop/no-chained-type-assertions": "error",
    "anti-slop/no-conditional-empty-object-spread": "error",
    "anti-slop/no-known-value-widening": "error",
    "anti-slop/no-module-mocking": "error",
    "anti-slop/no-object-parameters": "error",
    "anti-slop/no-reduce-accumulator-copy": "error",
    "anti-slop/no-reflect-apply": "error",
    "anti-slop/no-reflect-get": "error",
    "anti-slop/no-runtime-typeof": ["error", { allowInTypeGuards: true }],
    "anti-slop/no-shape-in-symbol-names": "error",
    "anti-slop/no-unknown-parameters": "error",
    "anti-slop/no-unknown-returns": "error",
    "anti-slop/no-unknown-type-aliases": "error",
    "anti-slop/no-unsafe-dictionary-type": "error",
    "anti-slop/no-widen-then-assert": "error",
    "anti-slop/require-safety-comment-for-type-assertion": "error",
    // Off until a one-time `vp lint --fix` sweep: it only inserts blank lines,
    // but touches many files at once.
    "anti-slop/require-readable-spacing": "off",

    // TanStack Router — https://tanstack.com/router/latest/docs/eslint/eslint-plugin-router
    "eslint-tanstack-router/create-route-property-order": "error",

    // TanStack Query — https://tanstack.com/query/latest/docs/eslint/eslint-plugin-query

    // React Compiler, recommended preset.
    // @see {@link https://github.com/TheAlexLichter/oxlint-react-compiler-rules/issues/1}
    "react-hooks-js/component-hook-factories": "error",
    "react-hooks-js/config": "error",
    "react-hooks-js/error-boundaries": "error",
    "react-hooks-js/gating": "error",
    "react-hooks-js/globals": "error",
    "react-hooks-js/immutability": "error",
    "react-hooks-js/incompatible-library": "error",
    "react-hooks-js/preserve-manual-memoization": "error",
    "react-hooks-js/purity": "error",
    "react-hooks-js/refs": "error",
    "react-hooks-js/set-state-in-effect": "warn",
    "react-hooks-js/set-state-in-render": "error",
    "react-hooks-js/static-components": "error",
    "react-hooks-js/unsupported-syntax": "error",
    "react-hooks-js/use-memo": "error",
    "react-hooks-js/void-use-memo": "error",

    // React Compiler rules that stay off.
    "react-hooks-js/capitalized-calls": "off",
    "react-hooks-js/fbt": "off",
    "react-hooks-js/hooks": "off",
    "react-hooks-js/invariant": "off",
    "react-hooks-js/memoized-effect-dependencies": "off",
    "react-hooks-js/no-deriving-state-in-effects": "off",
    "react-hooks-js/rule-suppression": "off",
    "react-hooks-js/syntax": "off",
    "react-hooks-js/todo": "off",

    // Keep-ours: concise arrow bodies stay allowed, because the autofix turns
    // `() => ({ ... })` into a block body and drops nothing useful.
    "eslint/arrow-body-style": "off",
    "eslint/curly": ["error", "multi-line"],
    "eslint/no-else-return": "error",
    "eslint/no-var": "warn",
    "eslint/prefer-const": "warn",
    "eslint/prefer-object-spread": "error",
    "eslint/prefer-spread": "warn",
    "eslint/yoda": "warn",
    // The logger replaces console in app code and packages; the override above
    // re-allows it in scripts, tests, config files and CLI entry points.
    "eslint/no-console": "error",

    // Safety and less-code rules (the published Oxc rule set). `==` against
    // `null` stays, because it is the deliberate "null or undefined" check.
    "eslint/eqeqeq": ["error", "always", { null: "ignore" }],
    "eslint/no-self-compare": "error",
    "eslint/no-throw-literal": "error",
    "eslint/no-useless-catch": "error",
    "eslint/no-useless-rename": "error",
    "eslint/object-shorthand": "error",
    "eslint/preserve-caught-error": "error",

    "typescript/ban-ts-comment": "error",
    "typescript/consistent-indexed-object-style": ["error", "record"],
    // Keep-ours: `interface` for object shapes, `type` for unions.
    "typescript/consistent-type-definitions": ["error", "interface"],
    "typescript/consistent-type-imports": [
      "error",
      { fixStyle: "inline-type-imports", prefer: "type-imports" },
    ],
    // A module whose specifiers are all types must not keep a runtime import.
    "typescript/no-import-type-side-effects": "error",
    "typescript/no-explicit-any": ["error", { fixToUnknown: true, ignoreRestArgs: true }],
    // Keep-ours: a permanent warning. Most sites are generic JSON boundaries
    // where a named type would only hide the shape.
    "typescript/no-restricted-types": [
      "warn",
      {
        types: {
          "Record<string, unknown>": {
            message:
              "Parse at the earliest, nearest I/O boundary into a specific domain type with the owner's existing validator (otherwise Zod). Keep one-off schemas inline; extract only for reuse.",
          },
          object: {
            message:
              "Parse at the earliest, nearest I/O boundary into a specific domain type with the owner's existing validator (otherwise Zod). Keep one-off schemas inline; extract only for reuse.",
          },
        },
      },
    ],
    "typescript/prefer-nullish-coalescing": "error",
    "typescript/switch-exhaustiveness-check": "error",

    // Type rules the shipped base set leaves off; every one is an error.
    "typescript/no-floating-promises": "error",
    // A deprecated API is replaced when the upgrade deprecates it, not later.
    "typescript/no-deprecated": "error",
    "typescript/no-misused-spread": "error",
    "typescript/no-base-to-string": "error",
    "typescript/restrict-template-expressions": "error",
    "typescript/no-redundant-type-constituents": "error",
    "typescript/no-useless-default-assignment": "error",

    // Keep-ours: the reduced-motion and ARIA patterns below are false positives
    // for this codebase's Base UI primitives.
    "jsx-a11y/prefer-tag-over-role": "off",
    "jsx-a11y/no-autofocus": "off",
    "jsx-a11y/no-noninteractive-element-interactions": "off",
    "react/no-children-prop": "off",

    // A scrolling output must take focus so a keyboard can scroll it (WCAG 2.1.1): a labelled
    // `role="region"` or a `<pre>` may have tabIndex={0}.
    "jsx-a11y/no-noninteractive-tabindex": [
      "error",
      { tags: ["pre"], roles: ["tabpanel", "region"] },
    ],
    // An empty table cell is not a control; a drawing canvas that takes keys is an application.
    "jsx-a11y/control-has-associated-label": [
      "error",
      { ignoreElements: ["audio", "canvas", "embed", "input", "textarea", "tr", "td", "video"] },
    ],
    "jsx-a11y/no-interactive-element-to-noninteractive-role": [
      "error",
      { tr: ["none", "presentation"], canvas: ["application", "img"] },
    ],
    "jsx-a11y/no-aria-hidden-on-focusable": "error",
    "jsx-a11y/no-redundant-roles": "error",
    "react/button-has-type": "error",
    "react/jsx-fragments": ["error", "syntax"],
    "react/jsx-no-target-blank": "error",
    "react/jsx-props-no-spread-multi": "error",
    "react/no-unknown-property": "error",

    // Packages resolve each other through `exports`, and their own files through
    // their package subpaths — never through `../`.
    "import/no-relative-parent-imports": "error",
    // Off, unlike the base set: its "prefer-inline" autofix rewrites
    // `import type { X }` into `import { type X }`, which `verbatimModuleSyntax`
    // keeps as a runtime side-effect import (the core import cycle). Mixed
    // imports still get inline `type` from consistent-type-imports; all-type
    // imports stay `import type`.
    "import/consistent-type-specifier-style": "off",
    "promise/no-new-statics": "error",

    "unicorn/escape-case": "warn",
    "unicorn/explicit-length-check": "warn",
    "unicorn/no-array-reverse": "warn",
    "unicorn/no-array-sort": "warn",
    "unicorn/prefer-array-flat-map": "error",
    "unicorn/switch-case-braces": ["error", "avoid"],
    "unicorn/throw-new-error": "error",

    // Less code, and the modern built-in instead of the hand-rolled variant.
    "unicorn/catch-error-name": "error",
    "unicorn/consistent-function-scoping": "error",
    "unicorn/no-abusive-eslint-disable": "error",
    "unicorn/no-typeof-undefined": "error",
    "unicorn/no-useless-spread": "error",
    "unicorn/prefer-at": "error",
    "unicorn/prefer-node-protocol": "error",
    "unicorn/prefer-optional-catch-binding": "error",
    "unicorn/prefer-string-replace-all": "error",
    "unicorn/prefer-structured-clone": "error",
  },

  ignorePatterns: [
    "node_modules/**",
    "dist/**",
    ".tanstack/**",
    ".wrangler/**",
    "src/routeTree.gen.ts",
    "src/i18n/paraglide/**",
    "src/i18n/project.inlang/**",
    // shadcn registry (ui-sdk-mira) code, written by `shadcn add`. Never hand-edited here, so our
    // formatting and house rules are not applied; hand-written components live in `src/components/`.
    "src/components/ui/**",
    "lint/anti-slop/**",
    ".agents/**",
    ".claude/**",
    ".internal/**",
  ],
} satisfies OxlintConfig;
