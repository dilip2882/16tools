import type { ReactNode } from "react";

import { Sidebar, type SidebarCategory } from "./sidebar";
import { TopBar } from "./top-bar";

interface AppShellProps {
  categories: readonly SidebarCategory[];
  total: number;
  children: ReactNode;
}

export function AppShell({ categories, total, children }: AppShellProps) {
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[232px_minmax(0,1fr)]">
      <Sidebar categories={categories} total={total} />
      <div data-nav-backdrop="" aria-hidden="true" />
      <div className="flex min-w-0 flex-col lg:py-2 lg:pr-2">
        <section className="flex min-h-0 flex-1 flex-col bg-background lg:rounded-lg lg:border lg:border-border">
          <TopBar />
          <div className="min-w-0 flex-1">{children}</div>
        </section>
      </div>
    </div>
  );
}
