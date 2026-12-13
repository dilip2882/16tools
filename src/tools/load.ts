import { lazy, type ComponentType, type LazyExoticComponent } from "react";

// Each `src/tools/<slug>/index.tsx` default-exports its widget. The glob is lazy, so every tool
// (and the heavy engine it imports) becomes its own chunk, fetched only on that tool's page.
const modules = import.meta.glob<{ default: ComponentType }>("./*/index.tsx");

const cache = new Map<string, LazyExoticComponent<ComponentType>>();

export function toolWidget(slug: string): LazyExoticComponent<ComponentType> | undefined {
  const load = modules[`./${slug}/index.tsx`];
  if (!load) return undefined;
  let widget = cache.get(slug);
  if (!widget) {
    widget = lazy(load);
    cache.set(slug, widget);
  }
  return widget;
}
