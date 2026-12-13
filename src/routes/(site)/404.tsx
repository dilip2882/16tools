import { createFileRoute } from "@tanstack/react-router";

import { Link } from "#/i18n/link";
import { m } from "#/i18n/messages";
import { SITE } from "#/site";

// Prerendered once to `dist/client/404.html`, which Cloudflare serves for every unknown path
// (`not_found_handling: "404-page"`), so it sits outside the locale segment.
export const Route = createFileRoute("/(site)/404")({
  head: () => ({
    meta: [
      { title: `${m.not_found__title()} · ${SITE.name}` },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotFoundPage,
});

export function NotFoundPage() {
  return (
    <main className="mx-auto max-w-5xl p-8">
      <h1 className="text-2xl font-semibold">{m.not_found__title()}</h1>
      <Link to="/tools/" className="mt-4 inline-block underline">
        {m.not_found__browse()}
      </Link>
    </main>
  );
}
