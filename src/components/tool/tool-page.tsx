import type { ToolPageData } from "#/catalog/tool-page";
import { ChevronRightIcon, LinkIcon, LockIcon, RelatedIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { recordVisit } from "#/lib/user-tools";

import { SaveButton } from "./save-button";
import { ToolHost } from "./tool-host";

function paragraphs(text: string): string[] {
  return text.split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== "");
}

const sectionTitle = "mb-4 text-[20px] font-semibold tracking-[-0.015em] text-foreground";

/** Two letters for the tool's tile: the first letters of its first two words. */
function monogram(title: string): string {
  const words = title
    .replaceAll(/[^\p{L}\p{N} ]/gu, " ")
    .split(" ")
    .filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

const barButton =
  "inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13.5px] font-medium text-foreground hover:bg-muted";

/**
 * The page around every tool, laid out like an app: a slim tool bar holding the one h1, the tool
 * filling the rest of the screen on desktop, a status line, then what it does and how.
 */
export function ToolPage({ data }: { data: ToolPageData }) {
  const { tool, runtime, category, related } = data;
  const saved = {
    slug: tool.slug,
    category: category.id,
    title: tool.title,
    description: tool.description,
  };
  return (
    <main className="flex w-full min-w-0 flex-col">
      <div data-tool-frame="" className="flex flex-col lg:min-h-[calc(100dvh-var(--topbar-h))]">
        <header className="z-20 flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1.5 border-y border-border bg-background px-3 py-2 sm:px-6 lg:sticky lg:top-(--topbar-h)">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-[9px] border text-[13px] font-semibold tracking-[-0.02em] text-foreground"
            style={{
              borderColor: `color-mix(in oklab, var(--cat-${category.id}) 35%, var(--border))`,
              backgroundColor: `color-mix(in oklab, var(--cat-${category.id}) 12%, var(--background))`,
            }}
          >
            {monogram(tool.title)}
          </span>
          <div className="min-w-0 flex-1 sm:flex-initial lg:max-w-[min(40rem,50%)]">
            <p className="flex min-w-0 items-baseline gap-1.5 text-[12px] leading-tight text-muted-foreground">
              <Link
                to="/$category/"
                params={{ category: category.id }}
                className="shrink-0 hover:text-foreground"
              >
                {category.name}
              </Link>
              {/* The one-line summary stays above the fold; the full one opens the article below. */}
              <span aria-hidden="true" className="max-lg:hidden">
                ·
              </span>
              <span className="truncate max-lg:hidden" title={tool.description}>
                {tool.description}
              </span>
            </p>
            <h1 className="line-clamp-2 text-[16px] leading-snug font-semibold tracking-[-0.01em] text-foreground">
              {tool.title}
            </h1>
          </div>
          <div className="flex items-center gap-0.5">
            <SaveButton tool={saved} />
            {related.length > 0 && (
              <a href="#related" className={barButton}>
                <RelatedIcon className="size-4" />
                <span className="max-sm:sr-only">{m.tool__related_short()}</span>
              </a>
            )}
            {/* BOOT_SCRIPT copies the address and fills the status for screen readers and eyes. */}
            <button
              type="button"
              data-copy-link=""
              data-copied-label={m.tool__copied()}
              className={barButton}
            >
              <LinkIcon className="size-4" />
              <span className="max-sm:sr-only">{m.tool__copy_link()}</span>
            </button>
            <span data-copy-status="" role="status" className="text-[13px] text-muted-foreground" />
          </div>
          <span className="ml-auto hidden items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[12.5px] text-muted-foreground md:inline-flex">
            <LockIcon className="size-3.5" />
            {m.tool__local()}
          </span>
        </header>

        {/* No accessible name: some tools name an inner panel after themselves, and two regions
            with one name are ambiguous. The h2 still heads it in the outline. */}
        <section
          data-tool
          className="flex min-h-0 flex-1 flex-col px-3 py-4 sm:px-6"
          ref={(node) => {
            if (node !== null) recordVisit(saved);
          }}
        >
          {/* Panels inside the tool use h3: this keeps the outline h1 → h2 → h3. */}
          <h2 className="sr-only">{tool.title}</h2>
          <ToolHost host={tool.host} runtime={runtime} size={data.size} />
        </section>

        <p className="flex min-h-8 items-center gap-2 border-t border-border bg-background px-3 py-1.5 text-[12.5px] text-muted-foreground sm:px-6 lg:sticky lg:bottom-0 lg:z-10">
          <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full bg-success" />
          {m.tool__privacy_note()}
        </p>
      </div>

      <div className="mx-auto mt-10 grid w-full max-w-6xl gap-10 px-4 pb-4 sm:px-6 xl:grid-cols-[minmax(0,1fr)_18.5rem] xl:gap-14">
        <div className="min-w-0">
          <nav aria-label={m.tool__breadcrumb()} className="text-[13.5px] text-muted-foreground">
            <ol className="flex flex-wrap items-center gap-1.5">
              <li>
                <Link to="/" className="hover:text-foreground">
                  {m.nav__home()}
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRightIcon className="size-3.5" />
              </li>
              <li>
                <Link
                  to="/$category/"
                  params={{ category: category.id }}
                  className="hover:text-foreground"
                >
                  {category.name}
                </Link>
              </li>
              <li aria-hidden="true">
                <ChevronRightIcon className="size-3.5" />
              </li>
              <li aria-current="page" className="text-foreground">
                {tool.title}
              </li>
            </ol>
          </nav>
          <h2 className="mt-4 text-[26px] leading-tight font-semibold tracking-[-0.025em] text-balance text-foreground sm:text-[30px]">
            {m.tool__about()}
          </h2>
          <p className="mt-3 max-w-3xl text-[17px] leading-relaxed text-pretty text-foreground">
            {tool.description}
          </p>
          <article className="mt-6 max-w-3xl text-[16px] leading-[1.7] [overflow-wrap:anywhere] text-muted-foreground">
            <div className="flex flex-col gap-4">
              {paragraphs(tool.intro).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
            {tool.howItWorks.length > 0 && (
              <section className="mt-10">
                <h2 className={sectionTitle}>{m.tool__how_it_works()}</h2>
                <ol className="flex flex-col gap-4">
                  {tool.howItWorks.map((step, index) => (
                    <li key={step} className="grid grid-cols-[30px_minmax(0,1fr)] gap-3.5">
                      <span
                        className="grid size-[30px] place-items-center rounded-full border border-input text-[13.5px] font-semibold text-foreground"
                        aria-hidden="true"
                      >
                        {index + 1}
                      </span>
                      <span className="pt-0.5">{step}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {tool.faq.length > 0 && (
              <section className="mt-10">
                <h2 className={sectionTitle}>{m.tool__faq()}</h2>
                <div className="border-t border-border">
                  {tool.faq.map((item, index) => (
                    <details
                      key={item.q}
                      data-faq=""
                      open={index === 0}
                      className="border-b border-border"
                    >
                      <summary className="flex cursor-pointer items-center py-4 text-[15.5px] font-[550] text-foreground">
                        {item.q}
                      </summary>
                      <p className="pb-5">{item.a}</p>
                    </details>
                  ))}
                </div>
              </section>
            )}
          </article>
        </div>

        {related.length > 0 && (
          <aside
            id="related"
            aria-labelledby="related-title"
            className="min-w-0 xl:sticky xl:top-[calc(var(--topbar-h)+24px)] xl:self-start"
          >
            <h2
              id="related-title"
              className="mb-2 text-[13px] font-semibold tracking-[0.04em] text-muted-foreground uppercase"
            >
              {m.tool__related()}
            </h2>
            <ul data-rail-list="" className="-mx-4 flex flex-col gap-0.5 px-4 xl:mx-0 xl:px-0">
              {related.map((entry) => (
                <li key={entry.slug} className="rounded-[10px]">
                  <Link
                    to="/tools/$slug/"
                    params={{ slug: entry.slug }}
                    className="grid h-full grid-cols-[12px_minmax(0,1fr)] gap-x-2.5 gap-y-0.5 rounded-[10px] px-3 py-2.5 hover:bg-muted"
                  >
                    <span
                      className="mt-[7px] size-[7px] rounded-full"
                      style={{ backgroundColor: `var(--cat-${entry.category})` }}
                      aria-hidden="true"
                    />
                    <span className="text-[14.5px] font-[550] text-foreground">{entry.title}</span>
                    <span className="col-start-2 line-clamp-2 self-start text-[13px] leading-snug text-muted-foreground">
                      {entry.description}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              to="/$category/"
              params={{ category: category.id }}
              className="mt-2 inline-block px-3 text-[14px] font-medium text-primary hover:underline"
            >
              {m.tool__all_in_category({ count: category.count, category: category.short })}
            </Link>
          </aside>
        )}
      </div>
    </main>
  );
}
