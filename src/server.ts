import {
  createServerEntry,
  createStartHandler,
  defaultStreamHandler,
} from "@tanstack/react-start/server";

import { paraglideMiddleware } from "#/i18n/paraglide/server.js";

const handleRequest = createStartHandler(defaultStreamHandler);

// Runs only at build time: the prerender renders every page through this entry, and the deploy
// is static files. Paraglide resolves each page's locale from its URL and scopes `getLocale()` to
// that render. The original request is passed on: the router matches `{-$locale}` itself.
export default createServerEntry({
  fetch(request, options) {
    return paraglideMiddleware(request, () => handleRequest(request, options));
  },
});
