import { useSyncExternalStore } from 'react';

import type { Incoming } from './file-inbox';

/** The event BOOT_SCRIPT fires after it stores a drop, a pick or a paste in window.__16toolsInbox. */
export const FILE_INBOX_EVENT = '16tools:files';

let pending: Incoming | null = null;
const listeners = new Set<() => void>();

function pull(): void {
  if (globalThis.window === undefined) return;
  const queued = globalThis.window.__16toolsInbox;
  if (!queued || queued.length === 0) return;
  globalThis.window.__16toolsInbox = [];
  const files: File[] = [];
  let text = '';
  for (const entry of queued) {
    files.push(...entry.files);
    if (entry.text) text = entry.text;
  }
  pending = { files, text };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) globalThis.window.addEventListener(FILE_INBOX_EVENT, pull);
  listeners.add(listener);
  // A file dropped before hydration is waiting in the window inbox: read it on mount.
  pull();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      globalThis.window.removeEventListener(FILE_INBOX_EVENT, pull);
    }
  };
}

function getSnapshot(): Incoming | null {
  return pending;
}

function getServerSnapshot(): Incoming | null {
  return null;
}

export function useIncomingFiles(): Incoming | null {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function clearIncoming(): void {
  pending = null;
  for (const listener of listeners) listener();
}
