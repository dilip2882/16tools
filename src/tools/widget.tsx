import { createElement, lazy, type ComponentType, type ReactElement } from "react";

// Each `src/tools/<slug>/index.tsx` default-exports its widget. The glob is lazy, so every tool
// (and the heavy engine it imports) becomes its own chunk, fetched only on that tool's page.
// Elements are created once here, never during render, so a widget keeps its state.
const modules = import.meta.glob<{ default: ComponentType }>("./*/index.tsx");

const WIDGETS: ReadonlyMap<string, ReactElement> = new Map(
  Object.entries(modules).map(([path, load]) => [
    path.split("/")[1] ?? path,
    createElement(lazy(load)),
  ]),
);

export function hasWidget(slug: string): boolean {
  return WIDGETS.has(slug);
}

export function ToolWidget({ slug }: { slug: string }) {
  return WIDGETS.get(slug) ?? null;
}
