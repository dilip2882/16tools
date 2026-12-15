import { StrictMode, startTransition } from "react";
import { hydrateRoot } from "react-dom/client";
import { Await, RouterProvider } from "@tanstack/react-router";
import { hydrate } from "@tanstack/react-router/ssr/client";

import { getRouter } from "#/router";

// Replaces Start's default client entry (`@tanstack/react-start/client`), which unconditionally
// registers the server-function RPC adapter and serialization plugins. This site has no server
// functions, and that adapter pulls the whole seroval encoder/decoder into the shared entry.

declare global {
  interface Window {
    $_TSR?: { h(): void };
  }
}

async function hydrateRouter() {
  const router = getRouter();
  // The Start plugin replaces this at build time, as its own entry does.
  router.update({ basepath: process.env.TSS_ROUTER_BASEPATH });
  if (router.stores.ids.get().length === 0) await hydrate(router);
  return router;
}

type Hydration = ReturnType<typeof hydrateRouter>;

function StartClient({ hydration }: { hydration: Hydration }) {
  return <Await promise={hydration}>{(router) => <RouterProvider router={router} />}</Await>;
}

startTransition(() => {
  const hydration = hydrateRouter().finally(() => window.$_TSR?.h());
  hydrateRoot(
    document,
    <StrictMode>
      <StartClient hydration={hydration} />
    </StrictMode>,
  );
});
