import {
  Link as RouterLink,
  type LinkComponentProps,
  type RegisteredRouter,
} from "@tanstack/react-router";
import type { ComponentType, ReactElement } from "react";

import { getLocale } from "./paraglide/runtime.js";
import { BASE_LOCALE, stripLocalePrefix } from "./locales";
import { LOCALE_ROUTE_PREFIX } from "./paths";

// Every internal link goes through this wrapper: `to` stays the unprefixed app path
// (`/tools/$slug/`), `params` are checked against the matching `/{-$locale}/…` route, and the
// active locale's segment is injected here. A raw router `Link` would drop the locale.
// External links are a plain `<a>`: they must never get a locale prefix.

type Prefixed<TTo extends string> = TTo extends "/"
  ? `/${typeof LOCALE_ROUTE_PREFIX}/`
  : `/${typeof LOCALE_ROUTE_PREFIX}${TTo}`;
type Unprefixed<T> = T extends `/${typeof LOCALE_ROUTE_PREFIX}/`
  ? "/"
  : T extends `/${typeof LOCALE_ROUTE_PREFIX}${infer Rest}`
    ? Rest
    : never;

/** The app paths without the locale segment: `/`, `/tools/`, `/tools/$slug/`, … */
export type AppPath = Unprefixed<NonNullable<LinkComponentProps["to"]>>;

export type LinkProps<TTo extends AppPath> = Omit<
  LinkComponentProps<"a", RegisteredRouter, string, Prefixed<TTo>>,
  "to"
> & { to: TTo };

// SAFETY: the public signature below already checked `to` and `params` against the prefixed
// route; the template-built path cannot be expressed in the router's route union.
const UncheckedRouterLink = RouterLink as unknown as ComponentType<Record<string, unknown>>;

export function Link<const TTo extends AppPath>(props: LinkProps<TTo>): ReactElement;
export function Link({ to, params, ...rest }: { to: string; params?: unknown }): ReactElement {
  const locale = getLocale();
  const extra = typeof params === "object" && params !== null ? params : {};
  return (
    <UncheckedRouterLink
      {...rest}
      params={{ ...extra, locale: locale === BASE_LOCALE ? undefined : locale }}
      to={`/${LOCALE_ROUTE_PREFIX}${stripLocalePrefix(to)}`}
    />
  );
}
