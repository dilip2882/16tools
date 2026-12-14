import { runInNewContext } from "node:vm";

import { describe, expect, test } from "vite-plus/test";

import { BOOT_SCRIPT, THEME_STORAGE_KEY, nextTheme, resolveTheme } from "./theme";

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

/** An element that matches the given selectors, for `closest` and `querySelector`. */
class FakeElement {
  focused = false;
  readonly attributes = new Map<string, string>();
  constructor(private readonly selectors: readonly string[]) {}
  closest(selector: string): FakeElement | null {
    return selector.split(",").some((part) => this.selectors.includes(part.trim())) ? this : null;
  }
  focus() {
    this.focused = true;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}

function broken(): never {
  throw new Error("storage is off");
}

type Listener = (event: { target?: unknown; key?: string }) => void;

const THEME_TOGGLE = new FakeElement(["[data-theme-toggle]"]);
const NAV_TOGGLE = new FakeElement(["[data-nav-toggle]"]);
const NAV_LINK = new FakeElement(["[data-nav] a"]);
const BACKDROP = new FakeElement(["[data-nav-backdrop]"]);
const ELSEWHERE = new FakeElement([]);

/** Runs the boot script against a fake page; `storage: false` makes storage throw. */
function boot(options: { stored?: string | null; prefersDark?: boolean; storage?: boolean }) {
  const store = new Map<string, string>();
  if (options.stored) store.set(THEME_STORAGE_KEY, options.stored);
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const classList = {
    toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
  };
  const listeners: Record<string, Listener[]> = {};
  const elements = [THEME_TOGGLE, NAV_TOGGLE, NAV_LINK, BACKDROP];
  for (const element of elements) {
    element.focused = false;
    element.attributes.clear();
  }
  runInNewContext(BOOT_SCRIPT, {
    document: {
      documentElement: { dataset, classList, style: {} },
      addEventListener: (type: string, listener: Listener) => {
        (listeners[type] ??= []).push(listener);
      },
      querySelector: (selector: string) => elements.find((element) => element.closest(selector)),
      querySelectorAll: (selector: string) =>
        elements.filter((element) => element.closest(selector)),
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
  const click = (target = THEME_TOGGLE) => {
    for (const listener of listeners.click ?? []) listener({ target });
  };
  const press = (key: string) => {
    for (const listener of listeners.keydown ?? []) listener({ key });
  };
  return { dataset, classes, store, click, press };
}

describe("BOOT_SCRIPT", () => {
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
    page.click(ELSEWHERE);
    expect(page.dataset).toMatchObject({ themeMode: "dark" });
  });

  test("the nav toggle opens the drawer and focuses its first link", () => {
    const page = boot({});
    page.click(NAV_TOGGLE);
    expect(page.dataset).toHaveProperty("navOpen");
    expect(NAV_TOGGLE.attributes.get("aria-expanded")).toBe("true");
    expect(NAV_LINK.focused).toBe(true);
    page.click(NAV_TOGGLE);
    expect(page.dataset).not.toHaveProperty("navOpen");
    expect(NAV_TOGGLE.attributes.get("aria-expanded")).toBe("false");
  });

  test("the backdrop and a link close the drawer; other clicks do not", () => {
    const page = boot({});
    page.click(NAV_TOGGLE);
    page.click(ELSEWHERE);
    expect(page.dataset).toHaveProperty("navOpen");
    page.click(BACKDROP);
    expect(page.dataset).not.toHaveProperty("navOpen");
    page.click(NAV_TOGGLE);
    page.click(NAV_LINK);
    expect(page.dataset).not.toHaveProperty("navOpen");
  });

  test("Escape closes the drawer and returns focus to the toggle", () => {
    const page = boot({});
    page.click(NAV_TOGGLE);
    page.press("Escape");
    expect(page.dataset).not.toHaveProperty("navOpen");
    expect(NAV_TOGGLE.focused).toBe(true);
  });
});
