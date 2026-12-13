import type { AnyRouter } from "@tanstack/react-router";

export interface HotkeyEvent {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

/** Ctrl/Cmd+K opens the palette; a plain K (or Alt/Shift variant) does not. */
export function isPaletteHotkey(event: HotkeyEvent): boolean {
  if (event.altKey || event.shiftKey) return false;
  return (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k";
}

export interface PointerClickEvent {
  button: number;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** A primary, unmodified left click only; modifier/middle clicks keep native link behavior. */
export function isModifiedClick(event: PointerClickEvent): boolean {
  return event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;
}

let activeRouter: AnyRouter | null = null;
let listening = false;

function onKeydown(event: KeyboardEvent): void {
  if (!isPaletteHotkey(event)) return;
  event.preventDefault();
  const router = activeRouter;
  if (!router) return;
  void import("./command-palette").then((module) =>
    module.mountCommandPalette(router, document.activeElement),
  );
}

function onClick(event: MouseEvent): void {
  if (isModifiedClick(event)) return;
  const target = event.target;
  if (!(target instanceof Element)) return;
  const triggerEl = target.closest("[data-search-trigger], [data-nav-trigger]");
  if (!triggerEl) return;
  const router = activeRouter;
  if (!router) return;

  // Capture phase, before the top-bar link's own SPA handler; stop it navigating to /tools/.
  event.preventDefault();
  event.stopPropagation();

  if (triggerEl.hasAttribute("data-search-trigger")) {
    void import("./command-palette").then((module) =>
      module.mountCommandPalette(router, triggerEl),
    );
  } else {
    void import("./mobile-nav").then((module) => module.mountMobileNav(router, triggerEl));
  }
}

/** Registers the two document listeners once; safe to call from every getRouter(). */
export function watchForPaletteShortcut(router: AnyRouter): void {
  activeRouter = router;
  if (listening) return;
  listening = true;
  document.addEventListener("keydown", onKeydown);
  document.addEventListener("click", onClick, true);
}
