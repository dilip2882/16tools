import type { LiveCategory } from "#/catalog";
import { Link } from "#/i18n/link";

/** Every category as a quiet hairline row: dot, name, one-line blurb and count. */
export function CategoryList({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            to="/$category/"
            params={{ category: category.id }}
            className="flex items-center gap-3 px-4 py-3 hover:bg-muted"
          >
            <span className="flex w-5 shrink-0 justify-center" aria-hidden="true">
              <span
                className="size-[7px] rounded-full"
                style={{ backgroundColor: `var(--cat-${category.id})` }}
              />
            </span>
            <span className="flex min-w-0 flex-1 items-baseline gap-2">
              <span className="shrink-0 font-[550] text-foreground">{category.name}</span>
              <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
                {category.blurb}
              </span>
            </span>
            <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
              {category.count}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
