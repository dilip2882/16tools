import type { HomeData } from "#/catalog/home";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { useUserTools } from "#/lib/user-tools";

import { ComposerShell } from "#/components/chat/composer-shell";
import { FileDropBox } from "#/components/home/file-drop-box";

import { HomeChips } from "./category-chips";
import { CategoryGrid } from "./category-grid";
import { Shelf } from "./shelf";
import { ToolCard } from "./tool-card";

const container = "mx-auto w-full max-w-6xl px-4 sm:px-6";

export function HomePage({ data }: { data: HomeData }) {
  const { recent, favorites } = useUserTools();
  const shortName = new Map<string, string>(
    data.categories.map((category) => [category.id, category.short]),
  );
  return (
    <main>
      <section className={`${container} pt-10 pb-0 sm:pt-14`}>
        <ComposerShell total={data.total} />
      </section>
      <div className={container} aria-hidden="true">
        <div className="mt-8 border-t border-border sm:mt-9" />
      </div>
      <section
        className={`${container} grid gap-8 pt-10 pb-8 sm:pt-14 xl:grid-cols-[minmax(0,1fr)_minmax(0,440px)] xl:items-center xl:gap-12`}
      >
        <div>
          <p className="mb-4 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            <span>{m.home__facts_tools({ count: data.total })}</span>
            <span>{m.home__facts_categories({ count: data.categories.length })}</span>
            <span>{m.home__facts_uploads()}</span>
            <span>{m.home__facts_signups()}</span>
          </p>
          <h1 className="max-w-3xl text-[30px] leading-[1.1] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[40px] lg:text-[44px]">
            {m.home__hero_title()}
          </h1>
          <p className="mt-4 max-w-2xl text-[16px] text-pretty text-muted-foreground sm:text-[17px]">
            {m.home__hero_lede()}
          </p>
        </div>
        <FileDropBox />
      </section>

      <HomeChips categories={data.categories} />

      <div className={container}>
        {recent.length > 0 && (
          <Shelf id="recent" title={m.home__recent()}>
            {recent.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} label={shortName.get(tool.category)} />
            ))}
          </Shelf>
        )}

        {favorites.length > 0 && (
          <Shelf id="favorites" title={m.home__favorites()}>
            {favorites.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} label={shortName.get(tool.category)} />
            ))}
          </Shelf>
        )}

        <Shelf id="popular" title={m.home__popular()} sub={m.home__popular_sub()}>
          {data.popular.map((tool) => (
            <ToolCard key={tool.slug} tool={tool} label={shortName.get(tool.category)} />
          ))}
        </Shelf>

        <section id="categories" aria-labelledby="categories-title" className="pt-10">
          <h2
            id="categories-title"
            className="mb-3.5 text-[19px] font-semibold tracking-[-0.015em] text-foreground"
          >
            {m.home__browse_categories()}
          </h2>
          <CategoryGrid categories={data.categories} />
        </section>

        {data.shelves.map((shelf) => (
          <Shelf
            key={shelf.category.id}
            id={`shelf-${shelf.category.id}`}
            title={shelf.category.name}
            mark={
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ backgroundColor: `var(--cat-${shelf.category.id})` }}
                aria-hidden="true"
              />
            }
            sub={shelf.category.blurb}
            more={
              <Link
                to="/$category/"
                params={{ category: shelf.category.id }}
                className="mr-1.5 text-[14px] font-medium whitespace-nowrap text-primary hover:underline"
              >
                {m.home__see_all_count({ count: shelf.category.count })}
              </Link>
            }
          >
            {shelf.tools.map((tool) => (
              <ToolCard key={tool.slug} tool={tool} />
            ))}
          </Shelf>
        ))}
      </div>
    </main>
  );
}
