import { createFileRoute } from "@tanstack/react-router";

import { InfoPage, InfoSection } from "#/components/site/info-page";
import { routeLocale } from "#/i18n/locales";
import { m } from "#/i18n/messages";

export const Route = createFileRoute("/{-$locale}/(site)/privacy/")({
  head: async ({ params }) => {
    const locale = routeLocale(params.locale);
    const { publicSeo } = await import("#/seo/site");
    return publicSeo({
      canonicalPath: "/privacy/",
      locale: params.locale,
      title: m.privacy__title({}, { locale }),
      description: m.privacy__description({}, { locale }),
    });
  },
  component: Privacy,
});

function Privacy() {
  return (
    <InfoPage path="/privacy/" title={m.privacy__title()} lead={m.privacy__description()}>
      <InfoSection title={m.privacy__files_title()}>
        <p>{m.privacy__files_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__stored_title()}>
        <p>{m.privacy__stored_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__none_title()}>
        <p>{m.privacy__none_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__devices_title()}>
        <p>{m.privacy__devices_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__chat_title()}>
        <p>{m.privacy__chat_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__ai_title()}>
        <p>{m.privacy__ai_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__models_title()}>
        <p>{m.privacy__models_body()}</p>
      </InfoSection>
      <InfoSection title={m.privacy__hosting_title()}>
        <p>{m.privacy__hosting_body()}</p>
      </InfoSection>
      <p className="text-[13px] text-muted-foreground">{m.privacy__updated()}</p>
    </InfoPage>
  );
}
