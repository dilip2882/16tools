import type { ReactNode } from "react";

import { HomeFileEntry } from "#/components/home/home-file-entry";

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
      <Sidebar categories={props.categories} total={props.total} />
      <div data-nav-backdrop="" aria-hidden="true" />
      <div className="flex min-h-screen min-w-0 flex-col bg-background lg:border-l lg:border-border">
        <TopBar total={props.total} />
        <div className="min-w-0 flex-1">{props.children}</div>
        <SiteFooter categories={props.categories} />
      </div>
      <HomeFileEntry />
    </div>
  );
}
