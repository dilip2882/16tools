/**
 * Lazy loading for heavy libraries.
 *
 * Heavy code must never be imported at the top of a module that a page loads
 * eagerly. Either `await import('pdf-lib')` inside the async function that
 * needs it, or wrap the import once with `lazyLib` to share one promise:
 *
 *   const loadPdfLib = lazyLib(() => import('pdf-lib'));
 *   const { PDFDocument } = await loadPdfLib();
 *
 * A failed load (offline, interrupted) is not cached, so a retry works.
 */
export function lazyLib<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (pending) return pending;
    const loading = load();
    const started = (async () => {
      try {
        return await loading;
      } catch (error) {
        pending = null;
        throw error;
      }
    })();
    pending = started;
    return started;
  };
}
