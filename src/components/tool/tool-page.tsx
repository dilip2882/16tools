import type { ToolPageData } from "#/catalog/tool-page";
import { ChevronRightIcon, LockIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { recordVisit } from "#/lib/user-tools";

import { SaveButton } from "./save-button";
import { ToolHost } from "./tool-host";

function paragraphs(text: string): string[] {
  return text.split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== "");
}

const sectionTitle = "mb-4 text-[20px] font-semibold tracking-[-0.015em] text-foreground";

/** The page around every tool: where it sits, the tool, then what it does and how. */
export function ToolPage({ data }: { data: ToolPageData }) {
  const { tool, runtime, category, related } = data;
  const saved = {
    slug: tool.slug,
    category: category.id,
    title: tool.title,
    description: tool.description,
  };
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-5 sm:px-6 sm:pt-7">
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

      <header className="flex flex-col gap-4 pt-3 pb-6 sm:flex-row sm:items-end sm:gap-8">
        <div className="min-w-0 flex-1">
          <h1 className="text-[26px] leading-tight font-semibold tracking-[-0.025em] text-balance text-foreground sm:text-[32px]">
            {tool.title}
          </h1>
          <p className="mt-2.5 max-w-3xl text-[16px] leading-relaxed text-pretty text-muted-foreground">
            {tool.description}
          </p>
          <p className="mt-3 flex items-center gap-2 text-[13.5px] text-muted-foreground">
            <LockIcon className="size-4 shrink-0" />
            {m.tool__privacy_note()}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <SaveButton tool={saved} />
          {/* BOOT_SCRIPT copies the address and fills the status for screen readers and eyes. */}
          <button
            type="button"
            data-copy-link=""
            data-copied-label={m.tool__copied()}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3.5 text-[14px] font-medium text-foreground hover:bg-muted"
          >
            {m.tool__copy_link()}
          </button>
          <span data-copy-status="" role="status" className="text-[13.5px] text-muted-foreground" />
        </div>
      </header>

      {/* No accessible name: some tools name an inner panel after themselves, and two regions
          with one name are ambiguous. The h2 still heads it in the outline. */}
      <section
        data-tool
        ref={(node) => {
          if (node !== null) recordVisit(saved);
        }}
      >
        {/* Panels inside the tool use h3: this keeps the outline h1 → h2 → h3. */}
        <h2 className="sr-only">{tool.title}</h2>
        <ToolHost host={tool.host} runtime={runtime} size={data.size} />
      </section>

      <div className="mt-12 grid gap-10 border-t border-border pt-10 xl:grid-cols-[minmax(0,1fr)_18.5rem] xl:gap-14">
        <article className="max-w-3xl text-[16px] leading-[1.7] [overflow-wrap:anywhere] text-muted-foreground">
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

        {related.length > 0 && (
          <aside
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
