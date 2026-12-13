import { ChevronRight } from "lucide-react";

import type { ToolEntry } from "#/catalog/types";
import { Link } from "#/i18n/link";

/** Hairline rows: the name, then what it does. */
export function ToolList({ tools }: { tools: readonly ToolEntry[] }) {
  return (
    <ul className="divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
      {tools.map((tool) => (
        <li key={tool.slug}>
          <Link
            to="/tools/$slug/"
            params={{ slug: tool.slug }}
            className="group flex items-center gap-3 px-4 py-3 hover:bg-sunken"
          >
            <span className="min-w-0 flex-1">
              <span className="font-medium text-ink">{tool.title}</span>
              <span className="mt-0.5 block text-sm text-ink-faint sm:line-clamp-1">
                {tool.description}
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-faint" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
