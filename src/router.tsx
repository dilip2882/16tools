import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { watchForPaletteShortcut } from "./components/shell/palette-trigger";
import { watchForStaleBuild } from "./stale-build";

if (typeof window !== "undefined") watchForStaleBuild();

export function getRouter() {
  // Cloudflare answers an unknown path with 404.html, rendered from the /404 route. The router reads
  // that path as /404 too, so hydration finds the matches the HTML came from (else React error 418).
  const notFoundPath =
    typeof document !== "undefined" && document.querySelector("[data-not-found]")
      ? window.location.pathname
      : undefined;
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    // Matches the prerendered `<path>/index.html` files and Cloudflare's `auto-trailing-slash`.
    trailingSlash: "always",
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
    rewrite: {
      input: ({ url }) => (url.pathname === notFoundPath ? new URL("/404", url) : undefined),
    },
  });

  if (typeof window !== "undefined") watchForPaletteShortcut(router);

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
