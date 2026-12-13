// A deploy replaces every hashed asset, so a tab opened before it asks for chunks that no longer
// exist. Reloading once picks up the new build; the guard stops a loop if an asset is truly gone.

const LOAD_FAILURE =
  /^(?:Failed to load chunk |Loading (?:CSS )?chunk \S+ failed|(?:Failed to fetch|error loading) dynamically imported module\b|Importing a module script failed\b|Unable to preload CSS\b)/;

const RELOADED_AT = "16tools:reloaded-for-new-build";
/** A second failure this soon after a reload is a real error, not a stale tab. */
const RELOAD_GUARD_MS = 10_000;

export function isLoadFailure(error: Error): boolean {
  return error.name === "ChunkLoadError" || LOAD_FAILURE.test(error.message);
}

/** Reloads the page unless it was just reloaded for this reason; says whether it did. */
export function reloadForNewBuild(): boolean {
  const last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0);
  if (Date.now() - last < RELOAD_GUARD_MS) return false;

  sessionStorage.setItem(RELOADED_AT, String(Date.now()));
  window.location.reload();
  return true;
}

/** Vite reports a failed dynamic import as `vite:preloadError`; others surface as rejections. */
export function watchForStaleBuild(): void {
  window.addEventListener("vite:preloadError", (event) => {
    if (reloadForNewBuild()) event.preventDefault();
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    if (reason instanceof Error && isLoadFailure(reason) && reloadForNewBuild()) {
      event.preventDefault();
    }
  });
}
