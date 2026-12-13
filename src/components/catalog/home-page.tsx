import type { LiveCategory } from "#/catalog";
import { m } from "#/i18n/messages";

import { CategoryList } from "./category-list";

export function HomePage({ categories }: { categories: readonly LiveCategory[] }) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
        {m.home__title()}
      </h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-faint">{m.site__description()}</p>
      <div className="mt-8">
        <CategoryList categories={categories} />
      </div>
    </main>
  );
}
