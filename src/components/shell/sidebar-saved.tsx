import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { useUserTools } from "#/lib/user-tools";

/** How many starred tools the sidebar lists; the home page shelf shows them all. */
const SIDEBAR_FAVORITES = 6;

/** The visitor's starred tools; nothing on the server, nothing when there are none. */
export function SidebarSaved({ itemClass }: { itemClass: string }) {
  const favorites = useUserTools().favorites.slice(0, SIDEBAR_FAVORITES);
  if (favorites.length === 0) return null;
  return (
    <>
      <div className="px-2.5 pb-1 pt-4 text-[12.5px] text-muted-foreground">
        {m.home__favorites()}
      </div>
      <nav aria-label={m.home__favorites()} className="flex flex-col gap-px">
        {favorites.map((tool) => (
          <Link
            key={tool.slug}
            to="/tools/$slug/"
            params={{ slug: tool.slug }}
            className={itemClass}
          >
            <span className="flex w-[18px] shrink-0 justify-center">
              <span
                className="size-[7px] rounded-full"
                style={{ backgroundColor: `var(--cat-${tool.category})` }}
              />
            </span>
            <span className="min-w-0 flex-1 truncate">{tool.title}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
