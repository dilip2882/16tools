import type { ReactNode } from "react";

import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";

export type InfoPath = "/about/" | "/privacy/" | "/licences/";

const PAGES: readonly { path: InfoPath; label: () => string }[] = [
  { path: "/about/", label: () => m.about__nav() },
  { path: "/privacy/", label: () => m.privacy__nav() },
  { path: "/licences/", label: () => m.licences__nav() },
];

// Own copies rather than #/components/site/icons: see the lazy-chunk note in NOW.md.
function Glyph({ children }: { children: ReactNode }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      {children}
    </svg>
  );
}

const ICONS: Record<InfoPath, ReactNode> = {
  "/about/": (
    <Glyph>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 16v-4m0-4h.01" />
    </Glyph>
  ),
  "/privacy/": (
    <Glyph>
      <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
      <path d="m9 12 2 2 4-4" />
    </Glyph>
  ),
  "/licences/": (
    <Glyph>
      <path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" />
      <path d="M7 21h10M12 3v18M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" />
    </Glyph>
  ),
};

/** About, Privacy and Licences: one narrow document column with a switcher between them. */
export function InfoPage({
  path,
  title,
  lead,
  children,
}: {
  path: InfoPath;
  title: string;
  lead: string;
  children: ReactNode;
}) {
  return (
    <main className="mx-auto w-full max-w-3xl px-4 pt-10 pb-6 sm:px-6">
      {/* No nav landmark: the footer already carries these links as "About this site". */}
      <div>
        <ul className="flex flex-wrap gap-2">
          {PAGES.map((page) => (
            <li key={page.path}>
              <Link
                to={page.path}
                aria-current={page.path === path ? "page" : undefined}
                className="inline-flex h-8 items-center rounded-full border border-border px-3.5 text-[13px] text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"
              >
                {page.label()}
              </Link>
            </li>
          ))}
        </ul>
      </div>
      <header className="mt-8">
        <div className="flex items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-[11px] border border-border text-foreground">
            {ICONS[path]}
          </span>
          <h1 className="text-[28px] leading-tight font-semibold tracking-[-0.025em] text-foreground sm:text-[32px]">
            {title}
          </h1>
        </div>
        <p className="mt-3 text-[17px] leading-relaxed text-pretty text-muted-foreground">{lead}</p>
      </header>
      <div className="mt-8 flex flex-col gap-8 [overflow-wrap:anywhere]">{children}</div>
    </main>
  );
}

/** One titled block of copy. */
export function InfoSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[19px] font-semibold tracking-[-0.01em] text-foreground">{title}</h2>
      <div className="mt-2 flex flex-col gap-3 text-[15px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}

/** A row of short promises, as cards. */
export function InfoCards({ items }: { items: readonly { title: string; body: string }[] }) {
  return (
    <ul className="grid gap-3 sm:grid-cols-3">
      {items.map((item) => (
        <li key={item.title} className="rounded-xl border border-border p-4">
          <p className="text-[15px] font-semibold text-foreground">{item.title}</p>
          <p className="mt-1 text-[14px] leading-relaxed text-muted-foreground">{item.body}</p>
        </li>
      ))}
    </ul>
  );
}
