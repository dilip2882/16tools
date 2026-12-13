import { useState, type MouseEvent } from "react";
import { createRoot, type Root } from "react-dom/client";
import { Drawer, DrawerBackdrop, DrawerContent, DrawerTitle } from "@ui-sdk/react/drawer";
import type { AnyRouter } from "@tanstack/react-router";

import { GridIcon, HomeIcon } from "#/components/site/icons";
import { BASE_LOCALE } from "#/i18n/locales";
import { getLocale } from "#/i18n/paraglide/runtime.js";
import { m } from "#/i18n/messages";
import { NavItemInner, SidebarFooter, navBase, type SidebarCategory } from "./sidebar";

interface MobileNavAppProps {
  router: AnyRouter;
  categories: readonly SidebarCategory[];
  total: number;
  returnFocus?: Element;
  onCloseComplete: () => void;
}

function isPlainActivation(event: MouseEvent<HTMLAnchorElement>): boolean {
  return event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

/** The optional locale segment is absent for the base locale, like the i18n Link injects. */
function localeParam() {
  const locale = getLocale();
  return locale === BASE_LOCALE ? undefined : locale;
}

function MobileNavApp({
  router,
  categories,
  total,
  returnFocus,
  onCloseComplete,
}: MobileNavAppProps) {
  const [open, setOpen] = useState(true);

  function activate(event: MouseEvent<HTMLAnchorElement>, navigate: () => void) {
    // Modifier/middle clicks keep native behavior (open in a new tab); plain clicks navigate in-app.
    if (!isPlainActivation(event)) return;
    event.preventDefault();
    setOpen(false);
    navigate();
  }

  return (
    <Drawer
      side="left"
      open={open}
      onOpenChange={(next) => {
        if (!next) setOpen(false);
      }}
      onOpenChangeComplete={(isOpenNow) => {
        if (!isOpenNow) onCloseComplete();
      }}
    >
      <DrawerBackdrop className="bg-black/40" />
      <DrawerContent
        finalFocus={returnFocus instanceof HTMLElement ? returnFocus : undefined}
        className="flex h-dvh w-[280px] max-w-[85vw] flex-col border-r border-border bg-popover p-2.5 text-popover-foreground"
      >
        <DrawerTitle className="sr-only">{m.nav__menu()}</DrawerTitle>
        <nav
          aria-label={m.nav__menu()}
          className="flex min-h-0 flex-1 flex-col gap-px overflow-y-auto py-1"
        >
          <a
            href="/"
            className={navBase}
            onClick={(event) =>
              activate(
                event,
                () =>
                  void router.navigate({
                    to: "/{-$locale}/",
                    params: { locale: localeParam() },
                  }),
              )
            }
          >
            <NavItemInner
              icon={<HomeIcon className="size-[18px] text-muted-foreground" />}
              label={m.nav__home()}
            />
          </a>
          <a
            href="/tools/"
            className={navBase}
            onClick={(event) =>
              activate(
                event,
                () =>
                  void router.navigate({
                    to: "/{-$locale}/tools/",
                    params: { locale: localeParam() },
                  }),
              )
            }
          >
            <NavItemInner
              icon={<GridIcon className="size-[18px] text-muted-foreground" />}
              label={m.nav__all_tools()}
              count={total}
            />
          </a>

          <div className="px-2.5 pb-1 pt-4 text-[12.5px] text-muted-foreground">
            {m.nav__categories()}
          </div>

          {categories.map((category) => (
            <a
              key={category.id}
              href={`/${category.id}/`}
              className={navBase}
              onClick={(event) =>
                activate(
                  event,
                  () =>
                    void router.navigate({
                      to: "/{-$locale}/$category/",
                      params: { category: category.id, locale: localeParam() },
                    }),
                )
              }
            >
              <NavItemInner categoryId={category.id} label={category.name} count={category.count} />
            </a>
          ))}

          <SidebarFooter />
        </nav>
      </DrawerContent>
    </Drawer>
  );
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;
let isOpen = false;

export async function mountMobileNav(
  router: AnyRouter,
  returnFocus?: Element | null,
): Promise<void> {
  if (isOpen) return;
  isOpen = true;

  const { liveCategories } = await import("#/catalog");
  const categories: SidebarCategory[] = liveCategories().map((category) => ({
    id: category.id,
    name: category.short,
    count: category.count,
  }));
  const total = categories.reduce((sum, category) => sum + category.count, 0);

  if (!host) {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  }

  root?.render(
    <MobileNavApp
      router={router}
      categories={categories}
      total={total}
      returnFocus={returnFocus ?? undefined}
      onCloseComplete={() => {
        isOpen = false;
        root?.render(null);
      }}
    />,
  );
}
