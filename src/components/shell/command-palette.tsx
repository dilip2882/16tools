import { useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/react/command";
import { Dialog, DialogBackdrop, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import type { AnyRouter } from "@tanstack/react-router";

import { m } from "#/i18n/messages";
import { searchTools } from "./palette-search";
import type { ToolEntry } from "#/catalog";

// This chunk imports nothing the eagerly loaded routes import (icons, locales, shared messages):
// a module shared with them would make the bundler split their chunks, about 1.7 KB more on
// every page.
const RESULT_LIMIT = 20;

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-4 shrink-0 text-muted-foreground"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

interface PaletteAppProps {
  router: AnyRouter;
  tools: readonly ToolEntry[];
  returnFocus?: Element;
  onCloseComplete: () => void;
}

function PaletteApp({ router, tools, returnFocus, onCloseComplete }: PaletteAppProps) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const results = trimmed ? searchTools(tools, query, RESULT_LIMIT) : [];

  function handleAction(value: string) {
    setOpen(false);
    // Keeps the current {-$locale} param.
    void router.navigate({
      to: "/{-$locale}/tools/$slug/",
      params: (previous: Record<string, string | undefined>) => ({ ...previous, slug: value }),
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false);
      }}
      onOpenChangeComplete={(isOpenNow) => {
        if (!isOpenNow) onCloseComplete();
      }}
    >
      <DialogBackdrop className="bg-black/40" />
      <DialogContent
        finalFocus={returnFocus instanceof HTMLElement ? returnFocus : undefined}
        className="flex max-h-[min(480px,calc(100dvh-2rem))] w-[min(640px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-border bg-popover p-0 text-popover-foreground shadow-xl"
      >
        <DialogTitle className="sr-only">{m.palette__placeholder()}</DialogTitle>
        <Command
          filter={false}
          query={query}
          onQueryChange={(next) => setQuery(next)}
          onAction={handleAction}
        >
          <div className="flex items-center gap-2 border-b border-border px-3.5 py-3">
            <SearchIcon />
            <CommandInput
              aria-label={m.palette__placeholder()}
              placeholder={m.palette__placeholder()}
              className="min-w-0 flex-1 bg-transparent text-[14px] text-foreground placeholder:text-muted-foreground"
            />
          </div>

          {trimmed === "" ? (
            <div className="px-4 py-8 text-center text-[13px] text-muted-foreground">
              {m.palette__hint()}
            </div>
          ) : null}
          {trimmed !== "" && results.length === 0 ? (
            <CommandEmpty className="px-4 py-8 text-center text-[13px] text-muted-foreground">
              {m.palette__empty({ query: trimmed })}
            </CommandEmpty>
          ) : null}

          <CommandList className="max-h-[320px] overflow-y-auto p-1.5">
            {results.map((tool) => (
              <CommandItem
                key={tool.slug}
                value={tool.slug}
                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 data-highlighted:bg-muted"
              >
                <span
                  aria-hidden="true"
                  className="size-[7px] shrink-0 rounded-full"
                  style={{ backgroundColor: `var(--cat-${tool.category})` }}
                />
                <span className="shrink-0 font-[550] text-foreground">{tool.title}</span>
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-muted-foreground">
                  {tool.description}
                </span>
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let isOpen = false;

export async function mountCommandPalette(
  router: AnyRouter,
  returnFocus?: Element | null,
): Promise<void> {
  if (isOpen) return;
  isOpen = true;

  const { TOOLS } = await import("#/catalog");

  if (!host) {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  }

  root?.render(
    <PaletteApp
      router={router}
      tools={TOOLS}
      returnFocus={returnFocus ?? undefined}
      onCloseComplete={() => {
        isOpen = false;
        root?.render(null);
      }}
    />,
  );
}
