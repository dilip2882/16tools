import type { LiveCategory } from "#/catalog";
import { m } from "#/i18n/messages";

import { CategoryList } from "./category-list";

export function HomePage({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.015em] text-foreground">
          {m.home__title()}
        </h1>
        <p className="mt-1 text-[13.5px] text-muted-foreground">{m.site__description()}</p>
      </header>
      <CategoryList categories={categories} />
    </main>
  );
}
