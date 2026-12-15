import { LockIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

import type { SidebarCategory } from "./sidebar";

const SITE_PAGES = [
  { path: "/about/", label: () => m.about__nav() },
  { path: "/privacy/", label: () => m.privacy__nav() },
  { path: "/licences/", label: () => m.licences__nav() },
] as const;

/** One hairline footer on every page: what the site is, every category, the privacy promise. */
export function SiteFooter({ categories }: { categories: readonly SidebarCategory[] }) {
  return (
    <footer className="mt-16 border-t border-border">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-10 sm:px-6 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="max-w-sm">
          <Link to="/" className="text-[16px] font-semibold tracking-tight">
            {SITE.name}
          </Link>
          <p className="mt-2 text-[14px] leading-relaxed text-muted-foreground">
            {m.footer__about()}
          </p>
          <p className="mt-4 flex items-center gap-2 text-[13px] text-muted-foreground">
            <LockIcon className="size-4 shrink-0" />
            {m.footer__privacy()}
          </p>
          <nav aria-label={m.info__nav()} className="mt-5">
            <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
              {SITE_PAGES.map((page) => (
                <li key={page.path}>
                  <Link to={page.path} className="text-muted-foreground hover:text-foreground">
                    {page.label()}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <nav aria-label={m.footer__categories()}>
          <h2 className="mb-3 text-[13px] font-semibold text-foreground">
            {m.footer__categories()}
          </h2>
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[14px] sm:grid-cols-3">
            <li>
              <Link to="/tools/" className="text-muted-foreground hover:text-foreground">
                {m.nav__all_tools()}
              </Link>
            </li>
            {categories.map((category) => (
              <li key={category.id}>
                <Link
                  to="/$category/"
                  params={{ category: category.id }}
                  className="text-muted-foreground hover:text-foreground"
                >
                  {category.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}
