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
      className="inline-flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3.5 text-[14px] font-medium text-foreground hover:bg-muted aria-pressed:border-foreground"
    >
      <StarIcon className={saved ? "size-4 fill-current" : "size-4"} />
      {saved ? m.tool__saved() : m.tool__save()}
    </button>
  );
}
