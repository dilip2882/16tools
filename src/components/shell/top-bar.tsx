import { MenuIcon, SearchIcon } from "#/components/site/icons";
import { ThemeToggle } from "#/components/site/theme-toggle";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

/** Sticky over the window scroll; `[data-topbar]` draws its hairline once the page has moved. */
export function TopBar({ total }: { total: number }) {
  return (
    <header
      data-topbar=""
      className="sticky top-0 z-30 flex h-(--topbar-h) shrink-0 items-center gap-2 bg-background px-3 sm:px-6"
    >
      <div className="flex min-w-0 items-center gap-1 lg:hidden">
        <button
          type="button"
          data-nav-toggle=""
          aria-expanded="false"
          aria-label={m.nav__menu()}
          className="-ml-1 inline-flex size-9 items-center justify-center rounded-md text-foreground hover:bg-muted"
        >
          <MenuIcon className="size-5" />
        </button>
        <Link to="/" className="text-[16px] font-semibold tracking-tight">
          {SITE.name}
        </Link>
      </div>
      <Link
        to="/tools/"
        data-search-trigger
        aria-label={m.nav__search_tools()}
        className="ml-auto inline-flex size-10 shrink-0 items-center justify-center gap-2.5 rounded-[10px] text-muted-foreground hover:bg-muted sm:mx-auto sm:h-10 sm:w-auto sm:max-w-[560px] sm:flex-1 sm:justify-start sm:border sm:border-input sm:bg-background sm:px-3 sm:hover:bg-background sm:hover:border-foreground/40"
      >
        <SearchIcon className="size-[18px] shrink-0" />
        <span className="hidden truncate text-[14.5px] sm:inline">
          {m.nav__search_placeholder({ count: total })}
        </span>
        <kbd className="ml-auto hidden rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground sm:inline-flex">
          {m.nav__search_kbd()}
        </kbd>
      </Link>
      <ThemeToggle />
    </header>
  );
}
