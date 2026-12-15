/**
 * Putting the launcher's hand-off into the tool on the page.
 *
 * Ported from OpenJellyKit's `file-delivery.ts`, trimmed to the browser-only, single-page flow:
 * wait for the tool to render and register its targets, then share the files out among its file
 * targets (or send pasted text to its text target). Loaded only when the inbox holds something.
 */
import type { FileTarget } from './file-targets';
import { currentFileTargets, currentTextTargets, onTargetRegistered } from './file-targets';
import { MAX_TEXT_BYTES } from './limits';
import { matchesAccept } from './files-basic';
import type { Incoming } from './file-inbox';

const TARGET_TIMEOUT_MS = 20_000;

function hasTarget(toolId: string): boolean {
  return (
    currentFileTargets().some((target) => target.toolId === toolId) ||
    currentTextTargets().some((target) => target.toolId === toolId)
  );
}

/** Resolves true once a file or text target for this tool has registered, or false on timeout. */
function waitForTargets(toolId: string): Promise<boolean> {
  if (hasTarget(toolId)) return Promise.resolve(true);
  return new Promise((resolve) => {
    let done = false;
    const finish = (found: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      off();
      resolve(found);
    };
    const off = onTargetRegistered(() => {
      if (hasTarget(toolId)) finish(true);
    });
    const timer = setTimeout(() => finish(hasTarget(toolId)), TARGET_TIMEOUT_MS);
  });
}

/** Shares files out among targets in registration order, as in OpenJellyKit's `shareOut`. */
function shareOut(
  files: readonly File[],
  targets: readonly Pick<FileTarget, 'accept' | 'multiple'>[],
) {
  let left = [...files];
  const taken = targets.map((target) => {
    const fitting = left.filter((file) => matchesAccept(file, target.accept));
    const chosen = target.multiple ? fitting : fitting.slice(0, 1);
    const chosenSet = new Set(chosen);
    left = left.filter((file) => !chosenSet.has(file));
    return chosen;
  });
  return { taken, left };
}

async function deliverFiles(toolId: string, files: readonly File[]): Promise<File[]> {
  const open = currentFileTargets().filter((target) => target.toolId === toolId && !target.paused);
  if (open.length > 0) {
    const shares = shareOut(files, open);
    shares.taken.forEach((share, index) => {
      if (share.length > 0) open[index]?.takeFiles(share);
    });
    const taken = shares.taken.flat();
    if (taken.length > 0) return taken;
  }
  // A tool that declares text files but shows only a text field reads a fitting file as text.
  const reader = currentTextTargets().find(
    (target) => target.toolId === toolId && target.accept !== undefined,
  );
  if (!reader?.accept) return [];
  const accept = reader.accept;
  for (const file of files) {
    if (!matchesAccept(file, accept) || file.size > MAX_TEXT_BYTES) continue;
    try {
      reader.takeText(await file.text());
      return [file];
    } catch {
      // Unreadable: leave it with the files that were not taken.
    }
  }
  return [];
}

export async function deliverIncoming(toolId: string, incoming: Incoming): Promise<void> {
  const ready = await waitForTargets(toolId);
  if (!ready) return;
  if (incoming.files.length > 0) {
    const taken = await deliverFiles(toolId, incoming.files);
    if (taken.length > 0) return;
  }
  if (incoming.text === '') return;
  const textTarget = currentTextTargets().find((target) => target.toolId === toolId);
  if (textTarget) textTarget.takeText(incoming.text);
}
