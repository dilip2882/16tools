import type { ReactNode } from "react";

import { ChevronRightIcon } from "#/components/site/icons";
import { m } from "#/i18n/messages";

interface ShelfProps {
  id: string;
  /** The heading; also names the arrow buttons. */
  title: string;
  /** Leading mark before the heading, such as a category dot. */
  mark?: ReactNode;
  sub?: string;
  /** A "See all" link at the end of the heading row. */
  more?: ReactNode;
  children: ReactNode;
}

const arrow =
  "size-8 items-center justify-center rounded-full border border-border bg-background text-foreground hover:border-input";

/**
 * A titled row of cards that scrolls sideways (CSS in `styles.css`, `[data-shelf]`). The arrow
 * buttons are handled by `BOOT_SCRIPT` and only show for a mouse; touch swipes, keyboard tabs.
 */
export function Shelf(props: ShelfProps) {
  return (
    <section
      id={props.id}
      aria-labelledby={`${props.id}-title`}
      data-shelf-root=""
      className="pt-9"
    >
      <div className="mb-3.5 flex items-center gap-3">
        <h2
          id={`${props.id}-title`}
          className="flex items-center gap-2.5 text-[19px] font-semibold tracking-[-0.015em] text-foreground"
        >
          {props.mark}
          {props.title}
        </h2>
        {props.sub !== undefined && (
          <span className="hidden text-[14px] text-muted-foreground sm:inline">{props.sub}</span>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          {props.more}
          <button
            type="button"
            data-shelf-step="-1"
            aria-label={m.shelf__previous({ name: props.title })}
            className={arrow}
          >
            <ChevronRightIcon className="size-4 rotate-180" />
          </button>
          <button
            type="button"
            data-shelf-step="1"
            aria-label={m.shelf__next({ name: props.title })}
            className={arrow}
          >
            <ChevronRightIcon className="size-4" />
          </button>
        </div>
      </div>
      <div data-shelf="" className="-mx-4 scroll-px-4 px-4 sm:-mx-6 sm:scroll-px-6 sm:px-6">
        {props.children}
      </div>
    </section>
  );
}
