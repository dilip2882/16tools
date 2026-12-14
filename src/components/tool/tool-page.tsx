import type { ToolPageData } from "#/catalog/tool-page";
import { ToolList } from "#/components/catalog/tool-list";
import { ChevronRightIcon, LockIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";

import { ToolHost } from "./tool-host";

function paragraphs(text: string): string[] {
  return text.split(/\n{2,}/).filter((paragraph) => paragraph.trim() !== "");
}

/** The page around every tool: where it sits, the tool, then what it does and how. */
export function ToolPage({ data }: { data: ToolPageData }) {
  const { tool, runtime, category, related } = data;
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pt-4 pb-12 sm:px-6 sm:pt-5">
      <nav aria-label={m.tool__breadcrumb()} className="mb-3 text-[13px] text-muted-foreground">
        <ol className="flex flex-wrap items-center gap-1">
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

      <header className="mb-5">
        <h1 className="text-[21px] font-semibold tracking-[-0.015em] text-foreground">
          {tool.title}
        </h1>
        <p className="mt-1 max-w-3xl text-[14px] text-muted-foreground">
          {tool.description}
          <span className="ml-2 inline-flex items-center gap-1 align-[-2px] text-[12.5px] whitespace-nowrap">
            <LockIcon className="size-3.5" />
            {m.tool__privacy_note()}
          </span>
        </p>
      </header>

      <section aria-label={tool.title} data-tool>
        <ToolHost host={tool.host} runtime={runtime} />
      </section>

      <div className="mt-12 grid gap-10 border-t border-border pt-10 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <article className="max-w-3xl space-y-8 text-[14.5px] leading-relaxed text-muted-foreground">
          <div className="space-y-3">
            {paragraphs(tool.intro).map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
          {tool.howItWorks.length > 0 && (
            <section>
              <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                {m.tool__how_it_works()}
              </h2>
              <ol className="list-decimal space-y-1.5 pl-5">
                {tool.howItWorks.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
            </section>
          )}
          {tool.faq.length > 0 && (
            <section>
              <h2 className="mb-3 text-[15px] font-semibold tracking-[-0.015em] text-foreground">
                {m.tool__faq()}
              </h2>
              <dl className="divide-y divide-border border-y border-border">
                {tool.faq.map((item) => (
                  <div key={item.q} className="py-3.5">
                    <dt className="font-[550] text-foreground">{item.q}</dt>
                    <dd className="mt-1">{item.a}</dd>
                  </div>
                ))}
              </dl>
            </section>
          )}
        </article>
        {related.length > 0 && (
          <aside>
            <h2 className="mb-3 text-[13px] font-semibold text-foreground">{m.tool__related()}</h2>
            <ToolList tools={related} />
          </aside>
        )}
      </div>
    </main>
  );
}
