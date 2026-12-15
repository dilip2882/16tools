import { Link } from "#/i18n/link";

interface RowTool {
  slug: string;
  title: string;
  description: string;
}

export const toolListClass =
  "divide-y divide-border overflow-hidden rounded-xl border border-border bg-background";

/** One hairline row: the name and a one-line muted description. The whole row is the link. */
export function ToolRow({ tool }: { tool: RowTool }) {
  return (
    <li>
      <Link
        to="/tools/$slug/"
        params={{ slug: tool.slug }}
        className="flex items-center gap-3 px-4 py-3 hover:bg-muted"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-0.5 sm:flex-row sm:items-baseline sm:gap-2.5">
          <span className="shrink-0 text-[14.5px] font-[550] text-foreground">{tool.title}</span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
            {tool.description}
          </span>
        </span>
      </Link>
    </li>
  );
}

/** Hairline-separated tool rows. */
export function ToolList({ tools }: { tools: readonly RowTool[] }) {
  return (
    <ul className={toolListClass}>
      {tools.map((tool) => (
        <ToolRow key={tool.slug} tool={tool} />
      ))}
    </ul>
  );
}
