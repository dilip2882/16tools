import { createFileRoute } from "@tanstack/react-router";

import { InfoPage, InfoSection } from "#/components/site/info-page";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

// The list and the notices load with this page only; `node scripts/make-licences.mjs` refreshes
// the list after a dependency change.
export const Route = createFileRoute("/{-$locale}/(site)/licences/")({
  loader: async () => (await import("#/content/licences.json")).default,
  head: async ({ loaderData, params }) => {
    const locale = routeLocale(params.locale);
    const { publicSeo } = await import("#/seo/site");
    return publicSeo({
      canonicalPath: "/licences/",
      locale: params.locale,
      title: m.licences__title({}, { locale }),
      description: m.licences__description({ count: loaderData?.packages.length ?? 0 }, { locale }),
    });
  },
  component: Licences,
});

function Licences() {
  const { packages, notices } = Route.useLoaderData();
  return (
    <InfoPage
      path="/licences/"
      title={m.licences__title()}
      lead={m.licences__description({ count: packages.length })}
    >
      <InfoSection title={m.licences__packages()}>
        <ul className="divide-y divide-border rounded-xl border border-border">
          {packages.map((pkg) => (
            <li key={pkg.name} className="flex items-center gap-3 px-4 py-2.5">
              <span className="min-w-0 flex-1">
                <span className="font-mono text-[13px] text-foreground">{pkg.name}</span>{" "}
                <span className="text-[13px] tabular-nums">{pkg.version}</span>
              </span>
              <span className="shrink-0 rounded-full border border-border px-2 py-0.5 text-[12px]">
                {pkg.licence}
              </span>
            </li>
          ))}
        </ul>
      </InfoSection>
      <InfoSection title={m.licences__notices()}>
        <p>{m.licences__notices_body()}</p>
        <pre className="rounded-xl border border-border bg-muted/40 p-4 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap text-foreground">
          {notices}
        </pre>
      </InfoSection>
    </InfoPage>
  );
}
