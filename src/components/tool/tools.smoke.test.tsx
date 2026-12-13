// @vitest-environment jsdom
import { act, type ComponentType } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vite-plus/test";

import { TOOLS } from "#/catalog";
import { ToolRuntimeProvider } from "#/ui/tool-runtime";

// Every tool's component mounts in a DOM and draws something, with its runtime as a page gives it.
// Unit tests cover the logic; this catches a tool that throws or renders nothing.
const modules = import.meta.glob<{ default: ComponentType }>("/src/tools/*/*/Tool.tsx");
/** A tool's first import transforms its whole engine graph; under a full parallel run that is slow. */
const MOUNT_TIMEOUT_MS = 20_000;

const hosts = [...new Set(TOOLS.map((tool) => tool.host))];

Reflect.set(globalThis, "IS_REACT_ACT_ENVIRONMENT", true);

/** jsdom lacks ResizeObserver, which every browser the site supports has; mounting needs no sizes. */
class NoopResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
if (!("ResizeObserver" in globalThis)) {
  Reflect.set(globalThis, "ResizeObserver", NoopResizeObserver);
}
let cleanup: (() => void) | undefined;
afterEach(() => cleanup?.());

test.each(hosts)(
  "%s mounts",
  async (host) => {
    const load = modules[`/src/tools/${host}/Tool.tsx`];
    expect(load, `no Tool.tsx for ${host}`).toBeDefined();
    if (!load) return;
    const { default: Tool } = await load();
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    cleanup = () => {
      act(() => root.unmount());
      container.remove();
    };
    const errors: unknown[] = [];
    const onError = (event: ErrorEvent) => errors.push(event.error);
    window.addEventListener("error", onError);
    await act(async () => {
      root.render(
        <ToolRuntimeProvider value={{ id: host, title: host, host }}>
          <Tool />
        </ToolRuntimeProvider>,
      );
    });
    window.removeEventListener("error", onError);
    expect(errors).toEqual([]);
    expect(container.childElementCount).toBeGreaterThan(0);
  },
  MOUNT_TIMEOUT_MS,
);
