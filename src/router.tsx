import { createRouter as createTanStackRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";
import { watchForPaletteShortcut } from "./components/shell/palette-trigger";
import { watchForStaleBuild } from "./stale-build";

if (typeof window !== "undefined") watchForStaleBuild();

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    // Matches the prerendered `<path>/index.html` files and Cloudflare's `auto-trailing-slash`.
    trailingSlash: "always",
    defaultPreload: "intent",
    defaultPreloadStaleTime: 0,
  });

  if (typeof window !== "undefined") watchForPaletteShortcut(router);

  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
