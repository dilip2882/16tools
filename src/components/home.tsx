import { categories, toolsIn } from "#/catalog";
import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

export function HomePage() {
  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="text-4xl font-bold">{SITE.name}</h1>
      <p className="mt-3 text-lg text-muted-foreground">{m.site__description()}</p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {categories.map((category) => (
          <li key={category.id}>
            <Link
              to="/$category/"
              params={{ category: category.id }}
              className="block rounded-lg border border-border p-4 hover:border-input"
            >
              <span className="font-medium">{category.name}</span>
              <span className="ml-2 text-sm text-muted-foreground">
                {toolsIn(category.id).length}
              </span>
              <p className="mt-1 text-sm text-muted-foreground">{category.summary}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
