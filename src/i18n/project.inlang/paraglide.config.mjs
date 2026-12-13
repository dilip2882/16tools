/**
 * The one Paraglide compiler configuration: the Vite plugin and `scripts/ensure.mjs` both load
 * it, so a build and a preflight compile write the same tree.
 *
 * The URL is the language: the base locale is unprefixed and every other locale is `/<code>/…`.
 * Paraglide's built-in URL patterns are exactly that rule, so no `urlPatterns` (and no URLPattern
 * polyfill). `trailingSlash` matches the router and the prerendered `<path>/index.html` files.
 */
export default {
  strategy: ["url", "baseLocale"],
  outputStructure: "message-modules",
  trailingSlash: "always",
};
