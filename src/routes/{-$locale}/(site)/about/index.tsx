import { createFileRoute } from "@tanstack/react-router";

import { InfoCards, InfoPage, InfoSection } from "#/components/site/info-page";
import { Link } from "#/i18n/link";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

const linkClass = "font-medium text-foreground underline underline-offset-4 hover:opacity-80";

export const Route = createFileRoute("/{-$locale}/(site)/about/")({
  loader: async () => {
    const catalog = await import("#/catalog");
    return { tools: catalog.TOOLS.length, categories: catalog.liveCategories().length };
  },
  head: async ({ loaderData, params }) => {
    const locale = routeLocale(params.locale);
    const { publicSeo } = await import("#/seo/site");
    return publicSeo({
      canonicalPath: "/about/",
      locale: params.locale,
      title: m.about__title({}, { locale }),
      description: m.about__description({ count: loaderData?.tools ?? 0 }, { locale }),
    });
  },
  component: About,
});

function About() {
  const { tools, categories } = Route.useLoaderData();
  return (
    <InfoPage path="/about/" title={m.about__title()} lead={m.about__description({ count: tools })}>
      <InfoCards
        items={[
          { title: m.about__device_title(), body: m.about__device_body() },
          { title: m.about__free_title(), body: m.about__free_body() },
          { title: m.about__anywhere_title(), body: m.about__anywhere_body() },
        ]}
      />
      <InfoSection title={m.about__what_title()}>
        <p>{m.about__what_body({ count: tools, categories })}</p>
        <p>
          <Link to="/tools/" className={linkClass}>
            {m.about__browse()}
          </Link>
        </p>
      </InfoSection>
      <InfoSection title={m.about__how_title()}>
        <p>{m.about__how_body()}</p>
      </InfoSection>
      <InfoSection title={m.about__source_title()}>
        <p>{m.about__source_body()}</p>
        <p>
          <Link to="/licences/" className={linkClass}>
            {m.about__licences_link()}
          </Link>
        </p>
      </InfoSection>
    </InfoPage>
  );
}
