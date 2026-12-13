import type { LiveCategory } from "#/catalog";
import { Link } from "#/i18n/link";

/** Every category that has tools, with its count. */
export function CategoryList({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <ul className="grid gap-px overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
      {categories.map((category) => (
        <li key={category.id} className="bg-surface">
          <Link
            to="/$category/"
            params={{ category: category.id }}
            className="flex h-full flex-col gap-1 px-4 py-3.5 hover:bg-sunken"
          >
            <span className="flex items-baseline justify-between gap-3">
              <span className="font-medium text-ink">{category.name}</span>
              <span className="text-sm text-ink-faint tabular-nums">{category.count}</span>
            </span>
            <span className="text-sm text-ink-faint">{category.blurb}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
