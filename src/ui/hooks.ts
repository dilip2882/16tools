'use client';

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  parseValues,
  serializeValues,
  startingValues,
  type Fields,
  type FieldValues,
} from '@/lib/fields';
import { isStateHash, readHashParams, writeHashParams } from '@/lib/hash-state';
import { isShortcut, likelyHasKeyboard, shortcutLabel } from '@/lib/platform';
import { createStore, sameShapeAs, type Store } from '@/lib/storage';
import { code } from '@/lib/strings';
import { useMounted, useStore } from './store-hooks';
import { useToolRuntime } from './tool-runtime';

export { useMounted, useStore };

const toolStores = new Map<string, Store<unknown>>();

/**
 * `useState` that survives reloads, for small per-tool preferences.
 * `name` must be unique: prefix it with the tool id, e.g. `code/base64:urlSafe`.
 * Never store the user's input or files here.
 *
 * What was stored by an earlier visit is only trusted when it has the shape
 * of `initial` (see `sameShapeAs`); otherwise the hook starts from `initial`.
 * A preference with a fixed set of values (a menu's choice) passes `validate`
 * to check membership: return the value, or `initial` to refuse it.
 */
export function useStoredState<T>(
  name: string,
  initial: T,
  validate?: (value: unknown) => T,
): [T, (next: T | ((current: T) => T)) => void] {
  const store = useMemo(() => {
    const key = code`pref.${name}`;
    let existing = toolStores.get(key) as Store<T> | undefined;
    if (!existing) {
      existing = createStore<T>(key, initial, validate ?? sameShapeAs(initial));
      toolStores.set(key, existing as Store<unknown>);
    }
    return existing;
    // The initial value and validator only matter the first time a key is seen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  const value = useStore(store);
  return [value, store.set];
}

/** The value, but only after it has stopped changing for `delayMs`. */
export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    if (delayMs <= 0) return;
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return delayMs <= 0 ? value : debounced;
}

export type LiveResult<T> = {
  /** The most recent finished computation, if any. */
  outcome: { ok: true; value: T } | { ok: false; error: unknown } | undefined;
  /** True while a newer input is waiting for or running its computation. */
  pending: boolean;
};

/**
 * Recomputes a result whenever `input` changes, after a short pause, ignoring
 * results that arrive out of order. `input` must be referentially stable
 * between renders unless it changed (build it with `useMemo`).
 */
export function useLiveResult<I, T>(
  input: I,
  compute: (input: I, signal: AbortSignal) => T | Promise<T>,
  delayMs = 120,
): LiveResult<T> {
  const [settled, setSettled] = useState<{ input: I; outcome: LiveResult<T>['outcome'] } | null>(
    null,
  );
  const run = useEffectEvent(compute);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const value = await run(input, controller.signal);
          if (!controller.signal.aborted) setSettled({ input, outcome: { ok: true, value } });
        } catch (error) {
          if (!controller.signal.aborted) setSettled({ input, outcome: { ok: false, error } });
        }
      })();
    }, delayMs);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [input, delayMs]);

  return { outcome: settled?.outcome, pending: settled?.input !== input };
}

export type FieldState<F extends Fields> = {
  values: FieldValues<F>;
  /** Sets one field. */
  set: <K extends keyof F>(key: K, value: FieldValues<F>[K]) => void;
  /** Sets several fields at once. */
  patch: (partial: Partial<FieldValues<F>>) => void;
  /** Back to the starting values: the defaults, or a preset's on a preset route. */
  reset: () => void;
  /** True when every field is at its starting value. */
  pristine: boolean;
};

export type FieldValuesOptions<F extends Fields> = {
  persist?: 'hash' | 'none';
  /**
   * Values to start from instead of the fields' defaults. Read once, when the
   * component mounts. On a preset route the preset's values are applied on
   * top, and with `persist: 'hash'` whatever the address holds on top of that.
   */
  initialValues?: Partial<FieldValues<F>>;
};

/**
 * State for a set of option fields. `fields` must be a module-level constant.
 *
 * The values start from, weakest first: each field's default, the caller's
 * `initialValues`, the preset's values when the page is a preset route, and
 * with `persist: 'hash'` the URL hash. The hash holds only what differs from
 * that starting point, so a copied link opens the same route in the same
 * state, and "reset" returns to what the route starts with.
 */
export function useFieldValues<F extends Fields>(
  fields: F,
  options: FieldValuesOptions<F> = {},
): FieldState<F> {
  const persist = options.persist ?? 'none';
  const runtime = useToolRuntime();
  // Starting values are fixed for the life of the component: they are what
  // "reset" returns to and what the hash is measured against.
  const [base] = useState<FieldValues<F>>(() =>
    startingValues(fields, { ...options.initialValues, ...runtime?.initialValues }),
  );
  const [values, setValues] = useState<FieldValues<F>>(() =>
    persist === 'hash' && typeof window !== 'undefined' && isStateHash()
      ? parseValues(fields, readHashParams(), base)
      : base,
  );

  useEffect(() => {
    if (persist !== 'hash') return;
    const timer = setTimeout(() => writeHashParams(serializeValues(fields, values, base)), 200);
    return () => clearTimeout(timer);
  }, [fields, persist, values, base]);

  const onHashChange = useEffectEvent(() => {
    const params = readHashParams();
    // An empty hash is state (everything at its starting value). An in-page
    // anchor is not ('#main' from the skip link, even one named like a field),
    // and nor is a hash that names none of the fields. Keep the values, and put
    // them back in the address.
    const keys = [...params.keys()];
    if (!isStateHash() || (keys.length > 0 && !keys.some((key) => Object.hasOwn(fields, key)))) {
      writeHashParams(serializeValues(fields, values, base));
      return;
    }
    setValues(parseValues(fields, params, base));
  });

  useEffect(() => {
    if (persist !== 'hash') return;
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [fields, persist, base]);

  const set = useCallback(
    <K extends keyof F>(key: K, value: FieldValues<F>[K]) =>
      setValues((current) => (current[key] === value ? current : { ...current, [key]: value })),
    [],
  );
  const patch = useCallback(
    (partial: Partial<FieldValues<F>>) => setValues((current) => ({ ...current, ...partial })),
    [],
  );
  const reset = useCallback(() => setValues(base), [base]);
  const pristine = useMemo(
    () => serializeValues(fields, values, base).toString() === '',
    [fields, values, base],
  );

  return { values, set, patch, reset, pristine };
}

/** An object URL for a Blob, revoked when the Blob changes or the component unmounts. */
export function useObjectUrl(blob: Blob | null | undefined): string | undefined {
  const [entry, setEntry] = useState<{ blob: Blob; url: string } | null>(null);
  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const timer = setTimeout(() => setEntry({ blob, url }), 0);
    return () => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
    };
  }, [blob]);
  return blob && entry?.blob === blob ? entry.url : undefined;
}

/** Ids for wiring a label, its control, a hint and an error together. */
export function useFieldIds(explicitId?: string) {
  const generated = useId();
  const id = explicitId ?? generated;
  return { id, hintId: `${id}-hint`, errorId: `${id}-error` };
}

/** Where a keystroke belongs to something other than the tool as a whole. */
const OWN_KEYS =
  'form, [role="dialog"], [role="menu"], [contenteditable]:not([contenteditable="false"])';

/**
 * Ctrl or Command with Enter runs the tool, from anywhere in it. Pass the
 * function that runs it, or `undefined` while it cannot run.
 *
 * The keys are left alone where they mean something else: when a handler
 * nearer the key has already taken them (an editor of the tool's own), inside
 * a form, a menu, a dialog or an editable region, and anywhere outside the
 * tool, such as the site's search field.
 *
 * Returns the keys as this device labels them ("Ctrl+Enter", "⌘Return") for
 * the run button's tooltip, or null where a keyboard is unlikely.
 */
export function useRunShortcut(run: (() => void) | undefined): string | null {
  const mounted = useMounted();
  const enabled = run !== undefined;
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (!run || !isShortcut(event, 'enter') || event.defaultPrevented || event.repeat) return;
    const target = event.target instanceof Element ? event.target : null;
    const inTool = target?.closest('[data-tool], [data-tool-layout]');
    if (!inTool && target !== document.body && target !== document.documentElement) return;
    if (target?.closest(OWN_KEYS)) return;
    event.preventDefault();
    run();
  });
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: KeyboardEvent) => onKey(event);
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [enabled]);
  return mounted && likelyHasKeyboard() ? shortcutLabel('enter') : null;
}

/*
 * Browser subscriptions and side effects that tools share. The house rule keeps effect
 * hooks out of pages and tools; each genuine subscription lives in one named hook here.
 */

/** Declarative `setInterval`: calls `callback` every `delayMs` while `delayMs` is not null. */
export function useInterval(callback: () => void, delayMs: number | null): void {
  const saved = useEffectEvent(callback);
  useEffect(() => {
    if (delayMs === null) return;
    const id = setInterval(() => saved(), delayMs);
    return () => clearInterval(id);
  }, [delayMs]);
}

/** Re-renders on an interval and returns the current timestamp. Pass `active=false` to pause. */
export function useNow(intervalMs: number, active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useInterval(() => setNow(Date.now()), active ? intervalMs : null);
  return now;
}

/** Runs `callback` on every animation frame while `active`; cancels the loop otherwise. */
export function useRafLoop(callback: () => void, active: boolean): void {
  const saved = useEffectEvent(callback);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const tick = () => {
      saved();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [active]);
}

/**
 * Self-rescheduling timer: after each `callback`, waits `getDelayMs()` before the next run.
 * `getDelayMs` returning null stops the loop; `resetKey` restarts it when it changes (e.g. the
 * tab becomes visible again after background throttling).
 */
export function useRecurringTimeout(
  callback: () => void,
  getDelayMs: () => number | null,
  active = true,
  resetKey?: unknown,
): void {
  const saved = useEffectEvent(callback);
  const getDelay = useEffectEvent(getDelayMs);
  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const schedule = () => {
      const delay = getDelay();
      if (delay === null || stopped) return;
      timer = setTimeout(() => {
        if (stopped) return;
        saved();
        schedule();
      }, delay);
    };
    schedule();
    return () => {
      stopped = true;
      if (timer !== undefined) clearTimeout(timer);
    };
    // resetKey is an explicit restart signal; the effect-event callbacks are always current.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, resetKey]);
}

/** Subscribes to one window event; the handler always sees the latest render's values. */
export function useWindowEvent<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions,
): void {
  const saved = useEffectEvent(handler);
  useEffect(() => {
    const listener = (event: WindowEventMap[K]) => saved(event);
    window.addEventListener(type, listener, options);
    return () => window.removeEventListener(type, listener, options);
  }, [type, options]);
}

/** Subscribes to one document event. */
export function useDocumentEvent<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  options?: boolean | AddEventListenerOptions,
): void {
  const saved = useEffectEvent(handler);
  useEffect(() => {
    const listener = (event: DocumentEventMap[K]) => saved(event);
    document.addEventListener(type, listener, options);
    return () => document.removeEventListener(type, listener, options);
  }, [type, options]);
}

/** A ref that is true while mounted and flips to false when the component unmounts. */
export function useMountedRef() {
  const ref = useRef(true);
  useEffect(
    () => () => {
      ref.current = false;
    },
    [],
  );
  return ref;
}

/** Runs `cleanup` on unmount; the closure always sees the latest render's refs and state. */
export function useUnmount(cleanup: () => void): void {
  const saved = useEffectEvent(cleanup);
  useEffect(() => () => saved(), []);
}

/**
 * Releases a resource owned by `value`: runs `cleanup(value)` with the previous value when
 * `value` changes, and with the current value on unmount — the lifetime of an object replaced
 * over time (an opened file, a decoded bitmap, an audio context).
 */
export function useCleanupValue<T>(value: T, cleanup: (value: T) => void): void {
  const saved = useEffectEvent(cleanup);
  useEffect(() => {
    return () => saved(value);
  }, [value]);
}

/**
 * Keeps `document.title` in sync with the tool while mounted and restores the page's original
 * title on unmount. `build(baseTitle)` derives the title from the title the page had at mount.
 */
export function useTabTitle(build: (baseTitle: string) => string): void {
  const buildTitle = useEffectEvent(build);
  const original = useRef<string | null>(null);
  useEffect(() => {
    original.current ??= document.title;
    document.title = buildTitle(original.current);
  });
  useUnmount(() => {
    if (original.current !== null) document.title = original.current;
  });
}

/**
 * Runs `draw(canvas)` after every render where `deps` changed, with the same cleanup timing as
 * an effect: the previous draw's returned cleanup runs before the next draw and on unmount.
 * The canvas is read from `ref`, which the tool attaches to its `<canvas>`.
 */
export function useCanvasDraw(
  ref: RefObject<HTMLCanvasElement | null>,
  draw: (canvas: HTMLCanvasElement) => void | (() => void),
  deps: readonly unknown[],
): void {
  const savedDraw = useEffectEvent(draw);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    return savedDraw(canvas);
    // The caller passes the drawing inputs as `deps`, like an effect's dependency array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/**
 * Runs `effect(element)` after every render where `deps` changed, with the same cleanup timing as
 * an effect: the previous effect's returned cleanup runs before the next run and on unmount. The
 * element is read from `ref`, which the tool attaches to its DOM node. This is the element-agnostic
 * counterpart to `useCanvasDraw`, for an imperative DOM API such as `element.animate()`.
 */
export function useElementEffect<T extends HTMLElement>(
  ref: RefObject<T | null>,
  effect: (element: T) => void | (() => void),
  deps: readonly unknown[],
): void {
  const savedEffect = useEffectEvent(effect);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    return savedEffect(element);
    // The caller passes the reactive inputs as `deps`, like an effect's dependency array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
