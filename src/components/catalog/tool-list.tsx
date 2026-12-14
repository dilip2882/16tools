import { ChevronRightIcon } from "#/components/site/icons";

import type { ToolEntry } from "#/catalog/types";
import { Link } from "#/i18n/link";

export const toolListClass =
  "divide-y divide-border overflow-hidden rounded-lg border border-border bg-background";

/**
 * One hairline row: a fixed 20px leading slot (empty until per-tool icons exist),
 * the name and a one-line muted description. The whole row is the link.
 */
export function ToolRow({ tool }: { tool: ToolEntry }) {
  return (
    <li>
      <Link
        to="/tools/$slug/"
        params={{ slug: tool.slug }}
        className="flex items-center gap-3 px-4 py-2.5 hover:bg-muted"
      >
        <span className="w-5 shrink-0" aria-hidden="true" />
        <span className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="shrink-0 font-[550] text-foreground">{tool.title}</span>
          <span className="min-w-0 flex-1 truncate text-[13px] text-muted-foreground">
            {tool.description}
          </span>
        </span>
        <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

/** Hairline-separated tool rows. */
export function ToolList({ tools }: { tools: readonly ToolEntry[] }) {
  return (
    <ul className={toolListClass}>
      {tools.map((tool) => (
        <ToolRow key={tool.slug} tool={tool} />
      ))}
    </ul>
  );
}
