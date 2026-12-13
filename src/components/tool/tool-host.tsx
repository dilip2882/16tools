import { ClientOnly } from "@tanstack/react-router";
import {
  Component,
  Fragment,
  Suspense,
  createElement,
  lazy,
  type ComponentType,
  type ReactElement,
  type ReactNode,
} from "react";

import { m } from "#/i18n/messages";
import { Button } from "#/ui/Button";
import { Notice, Skeleton } from "#/ui/feedback";
import { ToolRuntimeProvider, type ToolRuntime } from "#/ui/tool-runtime";

// One lazy chunk per tool, keyed `category/slug`. Elements are created once here, never during
// render, so a tool keeps its state when the page re-renders.
const modules = import.meta.glob<{ default: ComponentType }>("/src/tools/*/*/Tool.tsx");
const PREFIX = "/src/tools/";
const SUFFIX = "/Tool.tsx";
const TOOLS: ReadonlyMap<string, ReactElement> = new Map(
  Object.entries(modules).map(([path, load]) => [
    path.slice(PREFIX.length, -SUFFIX.length),
    createElement(lazy(load)),
  ]),
);

/** The exact messages browsers give when a chunk never arrived (usually a deploy since load). */
const LOAD_FAILURE =
  /^(?:Failed to load chunk |Loading (?:CSS )?chunk \S+ failed|(?:Failed to fetch|error loading) dynamically imported module\b|Importing a module script failed\b)/;

function isLoadFailure(error: Error): boolean {
  return error.name === "ChunkLoadError" || LOAD_FAILURE.test(error.message);
}

function ToolSkeleton() {
  return (
    <div className="flex min-h-[26rem] flex-col gap-4" aria-busy="true">
      <span className="sr-only" role="status">
        {m.tool__loading()}
      </span>
      <Skeleton className="h-14" />
      <div className="grid flex-1 gap-4 lg:grid-cols-2">
        <Skeleton className="min-h-64" />
        <Skeleton className="min-h-64 max-lg:hidden" />
      </div>
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
}

interface BoundaryState {
  error: Error | null;
  attempt: number;
}

class ToolBoundary extends Component<BoundaryProps, BoundaryState> {
  override state: BoundaryState = { error: null, attempt: 0 };

  static getDerivedStateFromError(error: Error): Partial<BoundaryState> {
    return { error };
  }

  override render() {
    const { error, attempt } = this.state;
    if (!error) return <Fragment key={attempt}>{this.props.children}</Fragment>;
    // A missing chunk stays missing until the page loads the new deploy; anything else may pass.
    const reload = isLoadFailure(error);
    return (
      <Notice
        tone="danger"
        role="alert"
        title={reload ? m.tool__load_failed_title() : m.tool__failed_title()}
        actions={
          reload ? (
            <Button size="sm" onClick={() => window.location.reload()}>
              {m.tool__reload()}
            </Button>
          ) : (
            <Button size="sm" onClick={() => this.setState({ error: null, attempt: attempt + 1 })}>
              {m.tool__retry()}
            </Button>
          )
        }
      >
        {m.tool__failed_body()}
      </Notice>
    );
  }
}

/**
 * Mounts the tool whose code `host` names, after hydration: tools use browser APIs while they
 * render, so the prerendered page carries a placeholder of the same size instead.
 */
export function ToolHost({ host, runtime }: { host: string; runtime: ToolRuntime }) {
  const tool = TOOLS.get(host);
  if (!tool) {
    return <Notice tone="danger" role="alert" title={m.tool__unavailable()} />;
  }
  return (
    <ClientOnly fallback={<ToolSkeleton />}>
      <ToolBoundary key={host}>
        <Suspense fallback={<ToolSkeleton />}>
          <ToolRuntimeProvider value={runtime}>{tool}</ToolRuntimeProvider>
        </Suspense>
      </ToolBoundary>
    </ClientOnly>
  );
}
