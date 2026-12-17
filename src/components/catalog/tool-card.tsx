import { Link } from "#/i18n/link";

/** What a card draws: catalogue entries and the visitor's saved tools both fit. */
interface CardTool {
  slug: string;
  category: string;
  title: string;
  description: string;
}

/** A tool as a card: category dot and label (when the list mixes categories), name, two lines. */
export function ToolCard({
  tool,
  label,
  featured = false,
}: {
  tool: CardTool;
  label?: string;
  /** A flagship tool: a taller card washed with its category colour. */
  featured?: boolean;
}) {
  return (
    <Link
      to="/tools/$slug/"
      params={{ slug: tool.slug }}
      className={`flex flex-col gap-1.5 rounded-xl border border-border px-4 pt-3.5 pb-4 transition-colors hover:border-input ${featured ? "min-h-[150px] justify-end" : "min-h-[124px] bg-background"}`}
      style={
        featured
          ? {
              backgroundColor: `color-mix(in oklab, var(--cat-${tool.category}) 7%, var(--background))`,
            }
          : undefined
      }
    >
      {label !== undefined && (
        <span className="flex items-center gap-2 text-[12.5px] text-muted-foreground">
          <span
            className="size-[7px] shrink-0 rounded-full"
            style={{ backgroundColor: `var(--cat-${tool.category})` }}
            aria-hidden="true"
          />
          {label}
        </span>
      )}
      <span
        className={`font-semibold tracking-[-0.005em] text-foreground ${featured ? "text-[18px]" : "text-[15px]"}`}
      >
        {tool.title}
      </span>
      <span className="line-clamp-2 text-[13.5px] leading-snug text-muted-foreground">
        {tool.description}
      </span>
    </Link>
  );
}
