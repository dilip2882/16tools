import type { ReactNode } from "react";

import { GridIcon, HomeIcon, LockIcon } from "#/components/site/icons";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

export interface SidebarCategory {
  id: string;
  name: string;
  count: number;
}

interface SidebarProps {
  categories: readonly SidebarCategory[];
  total: number;
}

export const navBase =
  "flex items-center gap-2.5 rounded-[7px] px-2.5 py-1.5 text-[13.5px] text-foreground hover:bg-muted data-[status=active]:bg-sel data-[status=active]:font-[550] data-[status=active]:hover:bg-sel";

const leading = "flex w-[18px] shrink-0 justify-center";

export function NavItemInner({
  icon,
  categoryId,
  label,
  count,
}: {
  icon?: ReactNode;
  categoryId?: string;
  label: string;
  count?: number;
}) {
  return (
    <>
      <span className={leading}>
        {categoryId ? (
          <span
            className="size-[7px] rounded-full"
            style={{ backgroundColor: `var(--cat-${categoryId})` }}
          />
        ) : (
          icon
        )}
      </span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {count !== undefined && (
        <span className="text-[13px] tabular-nums text-muted-foreground">{count}</span>
      )}
    </>
  );
}

export function SidebarFooter() {
  return (
    <div className="mt-auto flex items-center gap-2.5 px-2.5 pt-4 text-[13px] text-muted-foreground">
      <LockIcon className="size-[18px] shrink-0" />
      <span>{m.shell__on_device()}</span>
    </div>
  );
}

export function Sidebar({ categories, total }: SidebarProps) {
  return (
    <aside className="sticky top-0 hidden h-screen w-[232px] shrink-0 flex-col overflow-y-auto px-2.5 py-3.5 lg:flex">
      <Link to="/" className="px-2.5 pb-4 pt-1 text-[16px] font-semibold tracking-tight">
        {SITE.name}
      </Link>

      <nav className="flex flex-col gap-px">
        <Link to="/" activeOptions={{ exact: true }} className={navBase}>
          <NavItemInner
            icon={<HomeIcon className="size-[18px] text-muted-foreground" />}
            label={m.nav__home()}
          />
        </Link>
        <Link to="/tools/" className={navBase}>
          <NavItemInner
            icon={<GridIcon className="size-[18px] text-muted-foreground" />}
            label={m.nav__all_tools()}
            count={total}
          />
        </Link>
      </nav>

      <div className="px-2.5 pb-1 pt-4 text-[12.5px] text-muted-foreground">
        {m.nav__categories()}
      </div>

      <nav className="flex flex-col gap-px">
        {categories.map((category) => (
          <Link
            key={category.id}
            to="/$category/"
            params={{ category: category.id }}
            className={navBase}
          >
            <NavItemInner categoryId={category.id} label={category.name} count={category.count} />
          </Link>
        ))}
      </nav>

      <SidebarFooter />
    </aside>
  );
}
