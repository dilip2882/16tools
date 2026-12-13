import type { Tool } from "#/catalog";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";

export function ToolList({ tools }: { tools: readonly Tool[] }) {
  if (tools.length === 0) return <p className="mt-6 text-muted-foreground">{m.catalog__empty()}</p>;
  return (
    <ul className="mt-6 grid gap-3 sm:grid-cols-2">
      {tools.map((tool) => (
        <li key={tool.slug}>
          <Link
            to="/tools/$slug/"
            params={{ slug: tool.slug }}
            className="block rounded-lg border border-border p-4 hover:border-input"
          >
            <span className="font-medium">{tool.name}</span>
            {tool.status === "planned" && (
              <span className="ml-2 text-xs text-muted-foreground">
                {m.catalog__coming_soon_badge()}
              </span>
            )}
            <p className="mt-1 text-sm text-muted-foreground">{tool.summary}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}
