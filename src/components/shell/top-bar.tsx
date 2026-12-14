import { MenuIcon, SearchIcon } from "#/components/site/icons";
import { ThemeToggle } from "#/components/site/theme-toggle";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

export function TopBar() {
  return (
    <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-border px-3 sm:px-4">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <button
          type="button"
          data-nav-toggle=""
          aria-expanded="false"
          aria-label={m.nav__menu()}
          className="-ml-1 inline-flex size-9 items-center justify-center rounded-md text-foreground hover:bg-muted lg:hidden"
        >
          <MenuIcon className="size-5" />
        </button>
        <Link to="/" className="text-[15px] font-semibold tracking-tight lg:hidden">
          {SITE.name}
        </Link>
        {/* Breadcrumb slot: tool pages keep their in-content crumb for now; a later task lifts it here. */}
      </div>
      <div className="flex shrink-0 items-center gap-1 sm:gap-2">
        <Link
          to="/tools/"
          data-search-trigger
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-[13px] font-medium text-foreground hover:bg-muted"
        >
          <SearchIcon className="size-4 text-muted-foreground" />
          <span>{m.nav__search_tools()}</span>
          <kbd className="hidden rounded border border-border bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex">
            {m.nav__search_kbd()}
          </kbd>
        </Link>
        <ThemeToggle />
      </div>
    </header>
  );
}
