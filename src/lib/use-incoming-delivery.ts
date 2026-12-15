import { useEffect } from 'react';

import { take } from './file-inbox';

/**
 * Hands a waiting inbox item to the tool on this page. `pending` is checked synchronously by the
 * caller; when false (almost every page load) the delivery chunk is never requested.
 */
export function useIncomingDelivery(toolId: string, pending: boolean): void {
  useEffect(() => {
    if (!pending) return;
    let active = true;
    void import('./file-delivery').then(
      ({ deliverIncoming }) => {
        if (!active) return undefined;
        const incoming = take();
        if (!incoming) return undefined;
        return deliverIncoming(toolId, incoming);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [toolId, pending]);
}
