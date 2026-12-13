import {
  Link as RouterLink,
  type LinkComponentProps,
  type RegisteredRouter,
} from "@tanstack/react-router";

import { getLocale } from "./paraglide/runtime.js";
import { BASE_LOCALE } from "./locales";
import { LOCALE_ROUTE_PREFIX } from "./paths";

// Every internal link goes through this wrapper: `to` stays the unprefixed app path
// (`/tools/$slug/`), `params` are checked against the matching `/{-$locale}/…` route, and the
// active locale's segment is injected here. A raw router `Link` would drop the locale.
// External links are a plain `<a>`: they must never get a locale prefix.

type Prefixed<TTo extends string> = `/${typeof LOCALE_ROUTE_PREFIX}${TTo}`;
type Unprefixed<T> = T extends `/${typeof LOCALE_ROUTE_PREFIX}${infer Rest}` ? Rest : never;

/** The app paths without the locale segment: `/`, `/tools/`, `/tools/$slug/`, … */
export type AppPath = Unprefixed<NonNullable<LinkComponentProps["to"]>>;

export type LinkProps<TTo extends AppPath> = Omit<
  LinkComponentProps<"a", RegisteredRouter, string, Prefixed<TTo>>,
  "to"
> & { to: TTo };

export function Link<const TTo extends AppPath>(props: LinkProps<TTo>) {
  // SAFETY: TTo extends AppPath, so these props are one member of the LinkProps<AppPath> union;
  // TypeScript cannot relate the router's deferred conditional types to that union.
  const resolved = props as LinkProps<AppPath>;
  return <LocalizedLink {...resolved} />;
}

function LocalizedLink({ to, params, ...rest }: LinkProps<AppPath>) {
  const locale = { locale: getLocale() === BASE_LOCALE ? undefined : getLocale() };
  // `/{-$locale}` + an app path is exactly the router path it came from (see `Unprefixed`).
  const routerTo: Prefixed<AppPath> = `/${LOCALE_ROUTE_PREFIX}${to}`;
  const localized =
    params === undefined || params === true
      ? locale
      : params instanceof Function
        ? (previous: Parameters<typeof params>[0]) => ({ ...params(previous), ...locale })
        : { ...params, ...locale };
  return <RouterLink {...rest} to={routerTo} params={localized} />;
}
