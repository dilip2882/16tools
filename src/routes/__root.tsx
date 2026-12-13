import { HeadContent, Scripts, createRootRoute, useLocation } from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import { TanStackDevtools } from "@tanstack/react-devtools";

import { Link } from "#/i18n/link";
import { directionOf, localeFromPathname } from "#/i18n/locales";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";
import { NotFoundPage } from "./(site)/404";
import appCss from "../styles.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: SITE.name },
      { name: "description", content: m.site__description() },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFoundPage,
});

function RootDocument({ children }: { children: React.ReactNode }) {
  // The URL is the language: `lang` and `dir` follow the path on every navigation.
  const locale = localeFromPathname(useLocation({ select: (location) => location.pathname }));

  return (
    <html lang={locale} dir={directionOf(locale)}>
      <head>
        <HeadContent />
      </head>
      <body className="bg-white text-neutral-900 antialiased">
        <header className="border-b border-neutral-200">
          <nav className="mx-auto flex max-w-5xl items-center gap-6 p-4">
            <Link to="/" activeOptions={{ exact: true }} className="font-semibold">
              {SITE.name}
            </Link>
            <Link to="/tools/" className="text-sm text-neutral-600">
              {m.nav__all_tools()}
            </Link>
          </nav>
        </header>
        {children}
        <TanStackDevtools
          config={{ position: "bottom-right" }}
          plugins={[{ name: "Tanstack Router", render: <TanStackRouterDevtoolsPanel /> }]}
        />
        <Scripts />
      </body>
    </html>
  );
}
