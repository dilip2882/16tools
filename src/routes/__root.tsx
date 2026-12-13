import { HeadContent, Scripts, createRootRoute, useLocation } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import { AppShell } from "#/components/shell/app-shell";
import { directionOf, localeFromPathname } from "#/i18n/locales";
import { THEME_SCRIPT } from "#/theme";
import { NotFoundPage } from "./(site)/404";
import appCss from "#/styles.css?url";

export const Route = createRootRoute({
  staleTime: Infinity,
  loader: async () => {
    const { liveCategories } = await import("#/catalog");
    const categories = liveCategories().map((category) => ({
      id: category.id,
      name: category.short,
      count: category.count,
    }));
    return { categories, total: categories.reduce((sum, category) => sum + category.count, 0) };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  // The URL is the language: `lang` and `dir` follow the path on every navigation.
  const locale = localeFromPathname(useLocation({ select: (location) => location.pathname }));
  const { categories, total } = Route.useLoaderData();

  return (
    // THEME_SCRIPT sets the theme attributes on <html> before hydration.
    <html lang={locale} dir={directionOf(locale)} suppressHydrationWarning>
      <head>
        {/* Before the stylesheet, so the first paint already has the right theme. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="bg-canvas text-foreground antialiased">
        <AppShell categories={categories} total={total}>
          {children}
        </AppShell>
        <TanStackDevtools
          config={{ position: "bottom-right" }}
          plugins={[{ name: "Tanstack Router", render: <TanStackRouterDevtoolsPanel /> }]}
        />
        <Scripts />
      </body>
    </html>
  );
}
