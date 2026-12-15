import type { LiveCategory } from "#/catalog";
import { Link } from "#/i18n/link";

import { CategoryIcon } from "./category-icons";

/** The categories as cards: line icon, name, count and one line. 4 / 2 / 1 columns. */
export function CategoryGrid({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            to="/$category/"
            params={{ category: category.id }}
            className="grid h-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 rounded-xl border border-border bg-background p-4 transition-colors hover:border-input"
          >
            <span className="row-span-2 grid size-9 place-items-center rounded-[10px] border border-border text-foreground">
              <CategoryIcon id={category.id} className="size-[18px]" />
            </span>
            <span className="flex items-baseline gap-2 text-[15px] leading-snug font-semibold text-foreground">
              <span
                className="size-[7px] shrink-0 rounded-full"
                style={{ backgroundColor: `var(--cat-${category.id})` }}
                aria-hidden="true"
              />
              <span className="min-w-0">{category.name}</span>
            </span>
            <span className="text-[13px] tabular-nums text-muted-foreground">{category.count}</span>
            <span className="col-span-2 text-[13.5px] leading-snug text-muted-foreground">
              {category.blurb}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
