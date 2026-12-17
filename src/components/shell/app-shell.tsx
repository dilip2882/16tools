import type { ReactNode } from "react";

import { HomeFileEntry } from "#/components/home/home-file-entry";
import { m } from "#/i18n/messages";

import { Sidebar, type SidebarCategory } from "./sidebar";
import { SiteFooter } from "./site-footer";
import { TopBar } from "./top-bar";

interface AppShellProps {
  categories: readonly SidebarCategory[];
  total: number;
  children: ReactNode;
}

// The window is the only page scroller: no overflow on these wrappers, so the top bar, the chip
// row and the tool rail can stick.
export function AppShell(props: AppShellProps) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      {/* The first stop for a keyboard: past the sidebar and top bar, straight to the page's own content. */}
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-[14px] font-medium text-foreground shadow-md focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {m.nav__skip()}
      </a>
      <Sidebar categories={props.categories} total={props.total} />
      <div data-nav-backdrop="" aria-hidden="true" />
      <div className="flex min-h-screen min-w-0 flex-col bg-background lg:border-l lg:border-border">
        <TopBar total={props.total} />
        <div id="content" tabIndex={-1} className="min-w-0 flex-1 outline-none">
          {props.children}
        </div>
        <SiteFooter categories={props.categories} />
      </div>
      <HomeFileEntry />
    </div>
  );
}
