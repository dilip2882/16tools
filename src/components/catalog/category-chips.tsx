import type { ReactNode } from "react";

import type { LiveCategory } from "#/catalog";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";

const chip =
  "inline-flex h-8 shrink-0 items-center gap-2 rounded-lg border border-border px-3 text-[13.5px] whitespace-nowrap text-foreground hover:border-input aria-[current]:border-foreground aria-[current]:bg-foreground aria-[current]:font-medium aria-[current]:text-background";

function Dot({ id }: { id: string }) {
  return (
    <span
      className="size-[7px] shrink-0 rounded-full"
      style={{ backgroundColor: `var(--cat-${id})` }}
      aria-hidden="true"
    />
  );
}

/** The sticky row under the top bar; scrolls sideways with faded edges (`[data-chips]`). */
function ChipRow({ children }: { children: ReactNode }) {
  return (
    <div className="sticky top-(--topbar-h) z-20 border-b border-border bg-background">
      <nav
        aria-label={m.home__jump_to()}
        data-chips=""
        className="mx-auto flex w-full max-w-6xl gap-1.5 overflow-x-auto px-4 py-2.5 sm:px-6"
      >
        {children}
      </nav>
    </div>
  );
}

/** Home: jumps to the page's own sections. */
export function HomeChips({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <ChipRow>
      <a href="#popular" className={chip}>
        {m.home__popular()}
      </a>
      <a href="#categories" className={chip}>
        {m.nav__categories()}
      </a>
      {categories.map((category) => (
        <a key={category.id} href={`#shelf-${category.id}`} className={chip}>
          <Dot id={category.id} />
          {category.short}
        </a>
      ))}
    </ChipRow>
  );
}

/** Category pages: one chip per category; the router marks the current one `aria-current`. */
export function CategoryChips({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <ChipRow>
      <Link to="/tools/" className={chip}>
        {m.nav__all_tools()}
      </Link>
      {categories.map((category) => (
        <Link
          key={category.id}
          to="/$category/"
          params={{ category: category.id }}
          className={chip}
        >
          <Dot id={category.id} />
          {category.short}
        </Link>
      ))}
    </ChipRow>
  );
}
