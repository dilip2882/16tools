const LEADING_SLASH_REGEX = /^\/+/;
const TRAILING_SLASH_REGEX = /\/+$/;

/** How a canonical path ends: `never` (edtech's default) or `always` (a static `<path>/index.html` site). */
export type TrailingSlash = "always" | "never";

export function normalizeCanonicalPath(
  path: `/${string}`,
  trailingSlash: TrailingSlash = "never",
): `/${string}` {
  if (path === "/") {
    return path;
  }

  const trimmed = path.replace(LEADING_SLASH_REGEX, "").replace(TRAILING_SLASH_REGEX, "");
  return trailingSlash === "always" ? `/${trimmed}/` : `/${trimmed}`;
}
