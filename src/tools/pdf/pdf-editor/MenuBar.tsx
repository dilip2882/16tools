import { Check } from "lucide-react";
import { useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useDocumentEvent } from "#/ui";

export interface MenuAction {
  label: string;
  shortcut?: string;
  onSelect: () => void;
  disabled?: boolean;
  checked?: boolean;
}

export interface MenuGroup {
  label: string;
  actions: readonly MenuAction[];
}

function menuItems(panel: Element | null): HTMLButtonElement[] {
  if (!panel) return [];
  return Array.from(panel.querySelectorAll<HTMLButtonElement>("button:not(:disabled)"));
}

export function MenuBar({ label, menus }: { label: string; menus: readonly MenuGroup[] }) {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string | null>(null);

  function focusTrigger(menuLabel: string): void {
    const triggers = root.current?.querySelectorAll<HTMLButtonElement>("[data-menu-trigger]");
    if (!triggers) return;
    for (const trigger of triggers) {
      if (trigger.dataset.menuTrigger === menuLabel) trigger.focus();
    }
  }

  function show(menuLabel: string): void {
    setOpen(menuLabel);
    requestAnimationFrame(() => {
      const view = root.current?.querySelector('[role="menu"]');
      menuItems(view ?? null)[0]?.focus();
    });
  }

  function close(restoreFocus = false): void {
    const was = open;
    setOpen(null);
    if (restoreFocus && was) focusTrigger(was);
  }

  useDocumentEvent("pointerdown", (event) => {
    if (open === null) return;
    const target = event.target;
    if (target instanceof Node && root.current?.contains(target)) return;
    setOpen(null);
  });

  useDocumentEvent("keydown", (event) => {
    if (event.key === "Escape" && open !== null) {
      event.preventDefault();
      close(true);
    }
  });

  function onTriggerKey(event: ReactKeyboardEvent<HTMLButtonElement>, menuLabel: string): void {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      show(menuLabel);
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const index = menus.findIndex((menu) => menu.label === menuLabel);
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = menus[(index + step + menus.length) % menus.length];
      if (next) {
        focusTrigger(next.label);
        if (open !== null) show(next.label);
      }
    }
  }

  function onPanelKey(event: ReactKeyboardEvent<HTMLDivElement>, menuLabel: string): void {
    const panel = event.currentTarget;
    const items = menuItems(panel);
    const active = document.activeElement;
    const current = active instanceof HTMLButtonElement ? items.indexOf(active) : -1;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (items.length === 0) return;
      const next =
        event.key === "ArrowDown"
          ? items[(current + 1 + items.length) % items.length]
          : items[(current - 1 + items.length) % items.length];
      next?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      (event.key === "Home" ? items[0] : items.at(-1))?.focus();
    } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const index = menus.findIndex((menu) => menu.label === menuLabel);
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = menus[(index + step + menus.length) % menus.length];
      if (next) show(next.label);
    }
  }

  return (
    <div ref={root} role="menubar" aria-label={label} className="flex min-w-0 items-center gap-0.5">
      {menus.map((menu) => {
        const expanded = open === menu.label;
        return (
          <div key={menu.label} role="none" className="relative">
            <button
              type="button"
              role="menuitem"
              aria-haspopup="menu"
              aria-expanded={expanded}
              data-menu-trigger={menu.label}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => (expanded ? close() : show(menu.label))}
              onKeyDown={(event) => onTriggerKey(event, menu.label)}
              className="flex h-8 items-center rounded-md px-2 text-[13px] font-medium text-ink-soft hover:bg-sunken hover:text-ink aria-expanded:bg-sunken aria-expanded:text-ink max-sm:min-h-11 pointer-coarse:min-h-11"
            >
              {menu.label}
            </button>
            {expanded ? (
              <div
                role="menu"
                tabIndex={-1}
                aria-label={menu.label}
                onKeyDown={(event) => onPanelKey(event, menu.label)}
                className="absolute top-full left-0 z-40 mt-1 flex w-64 max-w-[calc(100vw-1rem)] flex-col rounded-lg border border-line bg-surface p-1 shadow-lift"
              >
                {menu.actions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    role="menuitem"
                    tabIndex={-1}
                    disabled={action.disabled}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      setOpen(null);
                      action.onSelect();
                    }}
                    className="flex min-h-8 w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] text-ink hover:bg-sunken focus-visible:bg-sunken focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent disabled:pointer-events-none disabled:opacity-40 max-sm:min-h-11 pointer-coarse:min-h-11"
                  >
                    <span className="min-w-0 flex-1 truncate">{action.label}</span>
                    {action.checked ? (
                      <Check aria-hidden="true" className="size-3.5 shrink-0 text-accent-text" />
                    ) : null}
                    {action.shortcut ? (
                      <span className="shrink-0 font-mono text-2xs text-ink-faint">
                        {action.shortcut}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
