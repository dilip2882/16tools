import { createFileRoute } from "@tanstack/react-router";

import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";

// Prerendered once to `dist/client/404.html`, which Cloudflare serves for every unknown path
// (`not_found_handling: "404-page"`), so it sits outside the locale segment.
export const Route = createFileRoute("/(site)/404")({
  head: async () => {
    const { noindexSeo } = await import("#/seo/site");
    return noindexSeo(m.not_found__title());
  },
  component: NotFoundPage,
});

export function NotFoundPage() {
  return (
    <main data-not-found className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6">
      <h1 className="text-[21px] font-semibold tracking-[-0.015em] text-foreground">
        {m.not_found__title()}
      </h1>
      <p className="mt-1 text-[14px] text-muted-foreground">{m.not_found__body()}</p>
      <Link
        to="/tools/"
        className="mt-5 inline-flex h-9 items-center rounded-md border border-border bg-background px-3.5 text-[13.5px] font-medium text-foreground hover:bg-muted"
      >
        {m.not_found__browse()}
      </Link>
    </main>
  );
}
