import { runInNewContext } from "node:vm";

import { describe, expect, test } from "vite-plus/test";

import { THEME_SCRIPT, THEME_STORAGE_KEY, nextTheme, resolveTheme } from "./theme";

test("the toggle cycles System → Light → Dark → System", () => {
  expect(nextTheme("system")).toBe("light");
  expect(nextTheme("light")).toBe("dark");
  expect(nextTheme("dark")).toBe("system");
});

test("system follows the device; a chosen theme ignores it", () => {
  expect(resolveTheme("system", true)).toBe("dark");
  expect(resolveTheme("system", false)).toBe("light");
  expect(resolveTheme("light", true)).toBe("light");
  expect(resolveTheme("dark", false)).toBe("dark");
});

class FakeElement {
  constructor(private readonly toggle: boolean) {}
  closest(selector: string): FakeElement | null {
    return selector === "[data-theme-toggle]" && this.toggle ? this : null;
  }
}

function broken(): never {
  throw new Error("storage is off");
}

type Listener = (event: { target?: unknown; key?: string }) => void;

/** Runs the boot script against a fake page; `storage: false` makes storage throw. */
function boot(options: { stored?: string | null; prefersDark?: boolean; storage?: boolean }) {
  const store = new Map<string, string>();
  if (options.stored) store.set(THEME_STORAGE_KEY, options.stored);
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const classList = {
    toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
  };
  const clicks: Listener[] = [];
  runInNewContext(THEME_SCRIPT, {
    document: {
      documentElement: { dataset, classList, style: {} },
      addEventListener: (_type: string, listener: Listener) => clicks.push(listener),
    },
    localStorage:
      options.storage === false
        ? { getItem: broken, setItem: broken, removeItem: broken }
        : {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => store.set(key, value),
            removeItem: (key: string) => store.delete(key),
          },
    matchMedia: () => ({ matches: options.prefersDark ?? false, addEventListener: () => {} }),
    addEventListener: () => {},
    navigator: { clipboard: { read: () => {} } },
    Element: FakeElement,
  });
  const click = (onToggle = true) => {
    for (const listener of clicks) listener({ target: new FakeElement(onToggle) });
  };
  return { dataset, classes, store, click };
}

describe("THEME_SCRIPT", () => {
  test("defaults to the device's theme when nothing is stored", () => {
    const page = boot({ prefersDark: true });
    expect(page.dataset).toMatchObject({ theme: "dark", themeMode: "system" });
    expect(page.classes.has("dark")).toBe(true);
  });

  test("a stored choice wins over the device", () => {
    const page = boot({ stored: "light", prefersDark: true });
    expect(page.dataset).toMatchObject({ theme: "light", themeMode: "light" });
    expect(page.classes.has("dark")).toBe(false);
  });

  test("ignores a stored value it does not know", () => {
    expect(boot({ stored: "sepia" }).dataset).toMatchObject({ themeMode: "system" });
  });

  test("falls back to system when storage throws, and the toggle still cycles", () => {
    const page = boot({ storage: false, prefersDark: false });
    expect(page.dataset).toMatchObject({ theme: "light", themeMode: "system" });
    page.click();
    expect(page.dataset).toMatchObject({ themeMode: "light" });
  });

  test("a click on the toggle cycles and stores the mode; system clears it", () => {
    const page = boot({ prefersDark: false });
    page.click();
    expect(page.dataset).toMatchObject({ theme: "light", themeMode: "light" });
    expect(page.store.get(THEME_STORAGE_KEY)).toBe("light");
    page.click();
    expect(page.dataset).toMatchObject({ theme: "dark", themeMode: "dark" });
    expect(page.classes.has("dark")).toBe(true);
    page.click();
    expect(page.dataset).toMatchObject({ theme: "light", themeMode: "system" });
    expect(page.store.has(THEME_STORAGE_KEY)).toBe(false);
  });

  test("a click elsewhere changes nothing", () => {
    const page = boot({ stored: "dark" });
    page.click(false);
    expect(page.dataset).toMatchObject({ themeMode: "dark" });
  });
});
