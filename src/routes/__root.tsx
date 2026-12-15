import { HeadContent, Scripts, createRootRoute, useLocation } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import { AppShell } from "#/components/shell/app-shell";
import { directionOf, localeFromPathname } from "#/i18n/locales";
import { BOOT_SCRIPT } from "#/theme";
import { NotFoundPage } from "./(site)/404";
import appCss from "#/styles.css?url";
// The Latin subset every page draws with: preloaded so the swap from the fallback font does not
// re-wrap the hero after first paint (it measured 0.13 CLS on the home page).
import interLatin from "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2?url";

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
      { name: "theme-color", content: "#ffffff", media: "(prefers-color-scheme: light)" },
      { name: "theme-color", content: "#141517", media: "(prefers-color-scheme: dark)" },
    ],
    links: [
      {
        rel: "preload",
        href: interLatin,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      { rel: "stylesheet", href: appCss },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "manifest", href: "/site.webmanifest" },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  // The URL is the language: `lang` and `dir` follow the path on every navigation.
  const locale = localeFromPathname(useLocation({ select: (location) => location.pathname }));
  const { categories, total } = Route.useLoaderData();
  // Inlined only in the server HTML; keeping the string out of the client bundle costs no JS chunk.
  const bootScript = import.meta.env.SSR ? BOOT_SCRIPT : "";

  return (
    // BOOT_SCRIPT sets the theme attributes on <html> before hydration.
    <html lang={locale} dir={directionOf(locale)} suppressHydrationWarning>
      <head>
        {/* Before the stylesheet, so the first paint already has the right theme. */}
        <script suppressHydrationWarning dangerouslySetInnerHTML={{ __html: bootScript }} />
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
