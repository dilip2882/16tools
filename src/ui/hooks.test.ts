// @vitest-environment jsdom
import { act, createElement, useEffect, type ReactElement, type RefObject } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import {
  useCanvasDraw,
  useCleanupValue,
  useDocumentEvent,
  useElementEffect,
  useInterval,
  useMountedRef,
  useNow,
  useRafLoop,
  useRecurringTimeout,
  useTabTitle,
  useUnmount,
  useWindowEvent,
} from './hooks';

/*
 * The shared subscription hooks, driven through a real root the same way the tool tests do.
 * Timers stay real: jsdom fires them, and act flushes the state updates they cause.
 */

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  // SAFETY: IS_REACT_ACT_ENVIRONMENT is an optional test-only flag React reads from globalThis.
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function render(element: ReactElement) {
  act(() => root.render(element));
}

async function waitUntil(predicate: () => boolean, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
  if (!predicate()) throw new Error('waitUntil timed out');
}

function NowProbe() {
  const now = useNow(30);
  return createElement('span', { 'data-testid': 'now' }, String(now));
}

function TabTitleProbe() {
  useTabTitle((base) => `Running · ${base}`);
  return null;
}

describe('event subscriptions', () => {
  it('useWindowEvent listens while mounted and stops on unmount', () => {
    const onKey = vi.fn();
    function H() {
      useWindowEvent('keydown', onKey);
      return null;
    }
    render(createElement(H));

    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b' }));
    });
    expect(onKey).toHaveBeenCalledTimes(2);

    act(() => root.unmount());
    act(() => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c' }));
    });
    expect(onKey).toHaveBeenCalledTimes(2);
  });

  it('useDocumentEvent subscribes to document events', () => {
    const onVisibility = vi.fn();
    function H() {
      useDocumentEvent('visibilitychange', onVisibility);
      return null;
    }
    render(createElement(H));

    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(onVisibility).toHaveBeenCalledTimes(1);
  });
});

describe('lifetime hooks', () => {
  it('useUnmount runs its cleanup only when the component unmounts', () => {
    const cleanup = vi.fn();
    function H() {
      useUnmount(cleanup);
      return null;
    }
    render(createElement(H));
    expect(cleanup).not.toHaveBeenCalled();

    act(() => root.unmount());
    expect(cleanup).toHaveBeenCalledTimes(1);
  });

  it('useMountedRef is true while mounted and false after unmount', async () => {
    let mountedRef: RefObject<boolean> | undefined;
    function H() {
      const ref = useMountedRef();
      useEffect(() => {
        mountedRef = ref;
      }, [ref]);
      return null;
    }

    await act(async () => {
      root.render(createElement(H));
    });
    expect(mountedRef?.current).toBe(true);

    act(() => root.unmount());
    expect(mountedRef?.current).toBe(false);
  });

  it('useCleanupValue releases the previous value on change and the latest on unmount', () => {
    const cleanup = vi.fn();
    function H({ value }: { value: string }) {
      useCleanupValue(value, cleanup);
      return null;
    }
    render(createElement(H, { value: 'a' }));
    expect(cleanup).not.toHaveBeenCalled();

    act(() => root.render(createElement(H, { value: 'b' })));
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(cleanup).toHaveBeenCalledWith('a');

    act(() => root.unmount());
    expect(cleanup).toHaveBeenCalledTimes(2);
    expect(cleanup).toHaveBeenLastCalledWith('b');
  });
});

describe('timers', () => {
  it('useInterval ticks while active and stops when the delay becomes null', async () => {
    let count = 0;
    function H({ active }: { active: boolean }) {
      useInterval(() => {
        count += 1;
      }, active ? 30 : null);
      return null;
    }
    render(createElement(H, { active: true }));
    await waitUntil(() => count >= 3);

    const stoppedAt = count;
    act(() => root.render(createElement(H, { active: false })));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    expect(count).toBe(stoppedAt);
  });

  it('useNow returns a timestamp that keeps updating', async () => {
    render(createElement(NowProbe));
    const first = Number(container.querySelector('[data-testid="now"]')?.textContent ?? 0);
    await waitUntil(
      () => Number(container.querySelector('[data-testid="now"]')?.textContent ?? 0) > first,
    );
    expect(
      Number(container.querySelector('[data-testid="now"]')?.textContent ?? 0),
    ).toBeGreaterThan(first);
  });

  it('useRecurringTimeout reschedules itself and stops on unmount', async () => {
    let count = 0;
    function H() {
      useRecurringTimeout(
        () => {
          count += 1;
        },
        () => 25,
      );
      return null;
    }
    render(createElement(H));
    await waitUntil(() => count >= 3);

    const atUnmount = count;
    act(() => root.unmount());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 90));
    });
    expect(count).toBe(atUnmount);
  });

  it('useRafLoop schedules frames only while active', () => {
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame');
    const onFrame = vi.fn();
    function H({ active }: { active: boolean }) {
      useRafLoop(onFrame, active);
      return null;
    }

    render(createElement(H, { active: false }));
    expect(rafSpy).not.toHaveBeenCalled();

    act(() => root.render(createElement(H, { active: true })));
    expect(rafSpy).toHaveBeenCalled();

    act(() => root.unmount());
    rafSpy.mockRestore();
  });
});

describe('document title', () => {
  it('useTabTitle derives the title and restores the original on unmount', () => {
    document.title = 'Original Title';
    render(createElement(TabTitleProbe));
    expect(document.title).toBe('Running · Original Title');

    act(() => root.unmount());
    expect(document.title).toBe('Original Title');
  });
});

describe('canvas drawing', () => {
  it('useCanvasDraw draws on mount, redraws when deps change, and runs cleanup', () => {
    const cleanup = vi.fn();
    const draw = vi.fn(() => cleanup);
    const canvas = document.createElement('canvas');
    const ref: RefObject<HTMLCanvasElement | null> = { current: canvas };
    function H({ dep }: { dep: number }) {
      useCanvasDraw(ref, draw, [dep]);
      return null;
    }

    render(createElement(H, { dep: 1 }));
    expect(draw).toHaveBeenCalledTimes(1);
    expect(cleanup).not.toHaveBeenCalled();

    act(() => root.render(createElement(H, { dep: 2 })));
    expect(draw).toHaveBeenCalledTimes(2);
    expect(cleanup).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(cleanup).toHaveBeenCalledTimes(2);
  });
});

describe('element effect', () => {
  it('useElementEffect runs with the ref element, re-runs when deps change, and cleans up', () => {
    const cleanup = vi.fn();
    const effect = vi.fn(() => cleanup);
    const div = document.createElement('div');
    const ref: RefObject<HTMLDivElement | null> = { current: div };
    function H({ dep }: { dep: number }) {
      useElementEffect(ref, effect, [dep]);
      return null;
    }

    render(createElement(H, { dep: 1 }));
    expect(effect).toHaveBeenCalledTimes(1);
    expect(effect).toHaveBeenCalledWith(div);
    expect(cleanup).not.toHaveBeenCalled();

    act(() => root.render(createElement(H, { dep: 2 })));
    expect(effect).toHaveBeenCalledTimes(2);
    expect(cleanup).toHaveBeenCalledTimes(1);

    act(() => root.unmount());
    expect(cleanup).toHaveBeenCalledTimes(2);
  });
});
