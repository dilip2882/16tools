import { StarIcon } from "#/components/site/icons";
import { m } from "#/i18n/messages";
import { type SavedTool, toggleFavorite, useUserTools } from "#/lib/user-tools";

/** Server renders the unpressed button; the stored list arrives after hydration. */
export function SaveButton({ tool }: { tool: SavedTool }) {
  const saved = useUserTools().favorites.some((item) => item.slug === tool.slug);
  return (
    <button
      type="button"
      aria-pressed={saved}
      onClick={() => toggleFavorite(tool)}
      className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13.5px] font-medium text-foreground hover:bg-muted"
    >
      <StarIcon className={saved ? "size-4 fill-current" : "size-4"} />
      <span className="max-sm:sr-only">{saved ? m.tool__saved() : m.tool__save()}</span>
    </button>
  );
}
