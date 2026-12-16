import { ClientOnly } from "@tanstack/react-router";
import {
  Component,
  Fragment,
  Suspense,
  createElement,
  lazy,
  type ReactElement,
  type ReactNode,
} from "react";

import { loadToolComponent } from "#/catalog/loaders";
import { AlertIcon } from "#/components/site/icons";
import { m } from "#/i18n/messages";
import { hasIncoming } from "#/lib/file-inbox";
import { useIncomingDelivery } from "#/lib/use-incoming-delivery";
import { isLoadFailure } from "#/stale-build";
import { ToolRuntimeProvider, type ToolRuntime } from "#/ui/tool-runtime";

// One lazy chunk per tool, keyed `category/slug`. Each element is created once, on first use,
// never during a re-render, so a tool keeps its state when the page re-renders.
const TOOLS = new Map<string, ReactElement>();

function toolElement(host: string): ReactElement {
  const known = TOOLS.get(host);
  if (known) return known;
  const element = createElement(lazy(() => loadToolComponent(host)));
  TOOLS.set(host, element);
  return element;
}

// Drawn here rather than with the kit's Skeleton, Notice and Button: those would put their modules
// on the first load of every tool page, which the shared JS budget cannot afford.
function Skeleton({ className }: { className: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-sunken ${className}`} />;
}

type Size = readonly [narrow: number, wide: number];

// Sized to the tool's own measured first render (`size`, from tool-heights.json) so the copy below
// does not move when the tool replaces it. Without a measurement: file tools often open as a short
// drop area; the others are taller (medians at 390 px: 828 vs 1244; at 1440: 516 vs 693).
function ToolSkeleton({ files, size }: { files: boolean; size: Size | undefined }) {
  const fallback = files ? "min-h-[30rem] lg:min-h-[28rem]" : "min-h-[40rem] lg:min-h-[36rem]";
  // A measured size is exact, even when it is shorter than the placeholder blocks would be.
  const height = size ? "h-(--tool-narrow) overflow-hidden lg:h-(--tool-wide)" : fallback;
  const block = size ? "min-h-0" : "min-h-64";
  const style: Record<`--${string}`, string> | undefined = size
    ? { "--tool-narrow": `${size[0]}px`, "--tool-wide": `${size[1]}px` }
    : undefined;
  return (
    <div className={`flex flex-col gap-4 ${height}`} style={style} aria-busy="true">
      <span className="sr-only" role="status">
        {m.tool__loading()}
      </span>
      <Skeleton className="h-14 shrink-0" />
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-2">
        <Skeleton className={block} />
        <Skeleton className={`${block} max-lg:hidden`} />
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
      <div
        role="alert"
        className="flex animate-fade gap-2.5 rounded-md border border-danger/35 bg-danger-soft px-3 py-2.5 text-sm text-ink"
      >
        <AlertIcon className="mt-0.5 size-4 shrink-0 text-danger" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">
            {reload ? m.tool__load_failed_title() : m.tool__failed_title()}
          </p>
          <p className="mt-0.5 text-ink-soft">{m.tool__failed_body()}</p>
          <button
            type="button"
            className="press mt-2 inline-flex h-8 items-center rounded-md border border-field bg-surface px-2.5 text-[13px] font-medium shadow-lift hover:bg-sunken max-sm:min-h-11"
            onClick={() =>
              reload
                ? window.location.reload()
                : this.setState({ error: null, attempt: attempt + 1 })
            }
          >
            {reload ? m.tool__reload() : m.tool__retry()}
          </button>
        </div>
      </div>
    );
  }
}

/**
 * Mounts the tool whose code `host` names, after hydration: tools use browser APIs while they
 * render, so the prerendered page carries a placeholder of the same size instead.
 */
export function ToolHost({
  host,
  runtime,
  size,
}: {
  host: string;
  runtime: ToolRuntime;
  size: Size | undefined;
}) {
  const tool = toolElement(host);
  const files = runtime.files !== undefined;
  // A drop on the home page can arrive with the route: when the inbox is empty this is one check
  // and the delivery chunk is never loaded.
  useIncomingDelivery(runtime.id, hasIncoming());
  return (
    <ClientOnly fallback={<ToolSkeleton files={files} size={size} />}>
      <ToolBoundary key={host}>
        <Suspense fallback={<ToolSkeleton files={files} size={size} />}>
          <ToolRuntimeProvider value={runtime}>{tool}</ToolRuntimeProvider>
        </Suspense>
      </ToolBoundary>
    </ClientOnly>
  );
}
