"use client";

import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export interface PlaceLayoutProps {
  header: ReactNode;
  stage: ReactNode;
  bar: ReactNode;
  inspector: ReactNode;
  notices?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/**
 * Editor layout for a visual placement tool: page stage on the left filling
 * the workspace, a 19rem inspector on the right, run/download bar under the
 * stage. On narrow screens the inspector follows the stage.
 */
export function PlaceLayout(props: PlaceLayoutProps) {
  return (
    <div
      className={cx(
        "relative flex h-full min-h-[560px] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-lift lg:h-[calc(100dvh-var(--topbar-h)-7.75rem)] lg:flex-none",
        props.className,
      )}
    >
      <header className="flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 border-b border-line bg-sunken/40 px-3 py-1.5">
        {props.header}
      </header>
      {props.notices ? (
        <div className="flex flex-col gap-2 border-b border-line px-3 py-2">{props.notices}</div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {props.stage}
          <div className="border-t border-line bg-surface px-3 py-2.5">{props.bar}</div>
        </div>
        <aside className="flex shrink-0 flex-col gap-4 overflow-y-auto border-t border-line p-4 lg:w-[19rem] lg:border-t-0 lg:border-l">
          {props.inspector}
        </aside>
      </div>
      {props.children}
    </div>
  );
}
