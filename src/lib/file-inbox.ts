/**
 * The one-slot hand-off from the home page's file entry to the tool route it opens.
 *
 * In memory only: the launcher puts the chosen files or text here and navigates; the tool host
 * takes them once, then the inbox is empty again. Kept tiny: every tool page imports the check.
 */
export interface Incoming {
  files: File[];
  /** Pasted text, when that is what was offered, and otherwise "". */
  text: string;
}

declare global {
  interface Window {
    /** Files captured by BOOT_SCRIPT before the launcher's chunk has loaded. */
    __16toolsInbox?: Incoming[];
  }
}

const waiting: Incoming[] = [];

export function give(incoming: Incoming): void {
  waiting.push(incoming);
}

/** Hands out the oldest waiting offer once; afterwards the inbox is empty. */
export function take(): Incoming | undefined {
  return waiting.shift();
}

export function hasIncoming(): boolean {
  return waiting.length > 0;
}
