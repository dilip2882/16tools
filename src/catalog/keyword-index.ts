import { useSyncExternalStore } from "react";

/**
 * Tool keywords for the `/tools/?q=` search, loaded on the first search instead of shipped in the
 * page: they are about 120 KB of the catalogue, and most visits never search. Until they arrive
 * the search matches titles and descriptions.
 */
let index: ReadonlyMap<string, readonly string[]> | undefined;
let pending: Promise<ReadonlyMap<string, readonly string[]>> | undefined;
const listeners = new Set<() => void>();

/** Loads the keyword map once; later calls share the same promise. */
export function loadKeywordIndex(): Promise<ReadonlyMap<string, readonly string[]>> {
  if (pending) return pending;
  const loading = import("#/catalog").then(({ TOOLS }) => {
    const loaded = new Map(TOOLS.map((tool) => [tool.slug, tool.keywords]));
    index = loaded;
    for (const listener of listeners) listener();
    return loaded;
  });
  // A failed chunk load may be retried by the next search.
  loading.catch(() => {
    pending = undefined;
  });
  pending = loading;
  return loading;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): ReadonlyMap<string, readonly string[]> | undefined {
  return index;
}

function serverSnapshot(): undefined {
  return undefined;
}

/** The keyword map once loaded; asking with `wanted` starts the load. */
export function useKeywordIndex(
  wanted: boolean,
): ReadonlyMap<string, readonly string[]> | undefined {
  if (wanted && index === undefined) void loadKeywordIndex().catch(() => undefined);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}
