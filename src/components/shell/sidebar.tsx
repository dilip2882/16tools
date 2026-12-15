import { GridIcon, HomeIcon, LockIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

import { SidebarSaved } from "./sidebar-saved";

export interface SidebarCategory {
  id: string;
  name: string;
  count: number;
}

interface SidebarProps {
  categories: readonly SidebarCategory[];
  total: number;
}

const navBase =
  "flex items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-[13.5px] text-foreground hover:bg-muted data-[status=active]:bg-sel data-[status=active]:font-[550] data-[status=active]:hover:bg-sel";

const leading = "flex w-[18px] shrink-0 justify-center";

export function Sidebar({ categories, total }: SidebarProps) {
  return (
    <aside
      data-nav=""
      className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col overflow-y-auto px-2.5 py-3.5 lg:flex"
    >
      <Link to="/" className="px-2.5 pb-4 pt-1 text-[16px] font-semibold tracking-tight">
        {SITE.name}
      </Link>

      <nav aria-label={m.footer__site()} className="flex flex-col gap-px">
        <Link to="/" activeOptions={{ exact: true }} className={navBase}>
          <HomeIcon className="size-[18px] text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{m.nav__home()}</span>
        </Link>
        <Link to="/tools/" activeOptions={{ exact: true }} className={navBase}>
          <GridIcon className="size-[18px] text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate">{m.nav__all_tools()}</span>
          <span className="text-[13px] tabular-nums text-muted-foreground">{total}</span>
        </Link>
      </nav>

      <SidebarSaved itemClass={navBase} />

      <div className="px-2.5 pb-1 pt-4 text-[12.5px] text-muted-foreground">
        {m.nav__categories()}
      </div>

      <nav aria-label={m.nav__tool_categories()} className="flex flex-col gap-px">
        {categories.map((category) => (
          <Link
            key={category.id}
            to="/$category/"
            params={{ category: category.id }}
            className={navBase}
          >
            <span className={leading}>
              <span
                className="size-[7px] rounded-full"
                style={{ backgroundColor: `var(--cat-${category.id})` }}
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{category.name}</span>
            <span className="text-[13px] tabular-nums text-muted-foreground">{category.count}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-auto flex items-center gap-2.5 px-2.5 pt-4 text-[13px] text-muted-foreground">
        <LockIcon className="size-[18px] shrink-0" />
        <span>{m.shell__on_device()}</span>
      </div>
    </aside>
  );
}
