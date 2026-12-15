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

interface FakeEvent {
  target?: unknown;
  key?: string;
  preventDefault?: () => void;
  dataTransfer?: { types?: string[]; files?: unknown[] };
  clipboardData?: { files?: unknown[]; getData?: (type: string) => string };
  relatedTarget?: unknown;
}

type Listener = (event: FakeEvent) => void;

/** An element that matches the given selectors, for `closest` and `querySelector`. */
class FakeElement {
  focused = false;
  readonly attributes = new Map<string, string>();
  readonly nodes = new Map<string, FakeElement>();
  readonly listeners: Record<string, Listener[]> = {};
  value = "";
  files: unknown[] = [];
  constructor(private readonly selectors: readonly string[]) {}
  closest(selector: string): FakeElement | null {
    return selector.split(",").some((part) => this.selectors.includes(part.trim())) ? this : null;
  }
  querySelector(selector: string): FakeElement | null {
    return this.nodes.get(selector) ?? null;
  }
  addEventListener(type: string, listener: Listener) {
    (this.listeners[type] ??= []).push(listener);
  }
  emit(type: string, event: FakeEvent = {}) {
    for (const listener of this.listeners[type] ?? []) listener(event);
  }
  focus() {
    this.focused = true;
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
}

class FakeCustomEvent {
  constructor(readonly type: string) {}
}

function broken(): never {
  throw new Error("storage is off");
}

const THEME_TOGGLE = new FakeElement(["[data-theme-toggle]"]);
const NAV_TOGGLE = new FakeElement(["[data-nav-toggle]"]);
const NAV_LINK = new FakeElement(["[data-nav] a"]);
const BACKDROP = new FakeElement(["[data-nav-backdrop]"]);
const ELSEWHERE = new FakeElement([]);
const DROP = new FakeElement(["[data-file-drop]"]);
const FILE_INPUT = new FakeElement(["[data-file-input]"]);
const PASTE_BUTTON = new FakeElement(["[data-file-paste]"]);
DROP.nodes.set("[data-file-input]", FILE_INPUT);

interface InboxEntry {
  files: unknown[];
  text: string;
}

interface Sandbox {
  __16toolsInbox?: InboxEntry[];
  document: {
    documentElement: {
      dataset: Record<string, string>;
      classList: { toggle: (name: string, on: boolean) => void };
      style: { colorScheme?: string };
    };
    addEventListener: (type: string, listener: Listener) => void;
    querySelector: (selector: string) => FakeElement | undefined;
    querySelectorAll: (selector: string) => FakeElement[];
  };
  localStorage: {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem: (key: string) => void;
  };
  matchMedia: () => { matches: boolean; addEventListener: () => void };
  navigator: {
    clipboard: {
      read?: () => void;
      readText?: () => Promise<string>;
      writeText?: (value: string) => Promise<void>;
    };
  };
  Element: typeof FakeElement;
  Event: typeof FakeCustomEvent;
  addEventListener: (type: string, listener: Listener) => void;
  dispatchEvent: (event: { type: string }) => boolean;
  window?: unknown;
}

/** Runs the boot script against a fake page; `storage: false` makes storage throw. */
function boot(options: {
  stored?: string | null;
  prefersDark?: boolean;
  storage?: boolean;
  home?: boolean;
  clipboardText?: string;
}) {
  const store = new Map<string, string>();
  if (options.stored) store.set(THEME_STORAGE_KEY, options.stored);
  const classes = new Set<string>();
  const dataset: Record<string, string> = {};
  const classList = {
    toggle: (name: string, on: boolean) => (on ? classes.add(name) : classes.delete(name)),
  };
  const listeners: Record<string, Listener[]> = {};
  const windowListeners: Record<string, Listener[]> = {};
  const events: string[] = [];
  const elements = [THEME_TOGGLE, NAV_TOGGLE, NAV_LINK, BACKDROP];
  if (options.home) elements.push(DROP, FILE_INPUT, PASTE_BUTTON);
  for (const element of elements) {
    element.focused = false;
    element.attributes.clear();
    element.value = "";
    element.files = [];
    for (const key of Object.keys(element.listeners)) delete element.listeners[key];
  }
  const sandbox: Sandbox = {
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
    navigator: {
      clipboard: {
        read: () => {},
        readText: () => Promise.resolve(options.clipboardText ?? ""),
      },
    },
    Element: FakeElement,
    Event: FakeCustomEvent,
    addEventListener: (type: string, listener: Listener) => {
      (windowListeners[type] ??= []).push(listener);
    },
    dispatchEvent: (event: { type: string }) => {
      events.push(event.type);
      return true;
    },
  };
  sandbox.window = sandbox;
  runInNewContext(BOOT_SCRIPT, sandbox);
  const click = (target = THEME_TOGGLE) => {
    for (const listener of listeners.click ?? []) listener({ target });
  };
  const press = (key: string) => {
    for (const listener of listeners.keydown ?? []) listener({ key });
  };
  const fireWindow = (type: string, event: FakeEvent = {}) => {
    for (const listener of windowListeners[type] ?? []) listener(event);
  };
  const fireDocument = (type: string, event: FakeEvent = {}) => {
    for (const listener of listeners[type] ?? []) listener(event);
  };
  return {
    dataset,
    classes,
    store,
    click,
    press,
    fireWindow,
    fireDocument,
    events,
    input: FILE_INPUT,
    /** The home page arrives after the script ran, as on a client-side navigation. */
    showHome: () => elements.push(DROP, FILE_INPUT, PASTE_BUTTON),
    get inbox() {
      return sandbox.__16toolsInbox;
    },
  };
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

  test("on the home page a drag shows the drop state and a drop fills the inbox", () => {
    const page = boot({ home: true });
    const png = { name: "photo.png", type: "image/png" };
    let prevented = false;
    page.fireWindow("dragover", {
      dataTransfer: { types: ["Files"] },
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
    expect(page.dataset).toHaveProperty("dragging");
    page.fireWindow("dragleave", { relatedTarget: null });
    expect(page.dataset).not.toHaveProperty("dragging");

    let dropPrevented = false;
    page.fireWindow("drop", {
      dataTransfer: { types: ["Files"], files: [png] },
      preventDefault: () => {
        dropPrevented = true;
      },
    });
    expect(dropPrevented).toBe(true);
    expect(page.events).toEqual(["16tools:files"]);
    expect(page.inbox).toEqual([{ files: [png], text: "" }]);
  });

  test("on the home page the file input and paste fill the inbox with files or text", () => {
    const page = boot({ home: true });
    const pdf = { name: "report.pdf", type: "application/pdf" };
    page.input.files = [pdf];
    page.input.value = "C:\\fakepath\\report.pdf";
    page.fireDocument("change", { target: page.input });
    expect(page.input.value).toBe("");
    expect(page.inbox).toEqual([{ files: [pdf], text: "" }]);

    let prevented = false;
    page.fireDocument("paste", {
      clipboardData: { files: [], getData: () => '{"a":1}' },
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
    expect(page.events).toEqual(["16tools:files", "16tools:files"]);
    expect(page.inbox?.[1]).toEqual({ files: [], text: '{"a":1}' });
  });

  test("on the home page paste inside a field is left to the field", () => {
    const page = boot({ home: true });
    let prevented = false;
    page.fireDocument("paste", {
      target: { tagName: "TEXTAREA", isContentEditable: false },
      clipboardData: { files: [], getData: () => "hello" },
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(false);
    expect(page.inbox).toBeUndefined();
  });

  test("file capture does not run on pages without the drop box", () => {
    const page = boot({});
    let prevented = false;
    page.fireWindow("dragover", {
      dataTransfer: { types: ["Files"] },
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(false);
    expect(page.inbox).toBeUndefined();
  });

  test("capture starts when the drop box appears after the script ran", () => {
    const page = boot({});
    const png = { name: "photo.png", type: "image/png" };
    page.showHome();
    let prevented = false;
    page.fireWindow("drop", {
      dataTransfer: { types: ["Files"], files: [png] },
      preventDefault: () => {
        prevented = true;
      },
    });
    expect(prevented).toBe(true);
    expect(page.inbox).toEqual([{ files: [png], text: "" }]);
  });

  test("the Paste button reads clipboard text into the inbox", async () => {
    const page = boot({ home: true, clipboardText: '{"paste": true}' });
    page.click(PASTE_BUTTON);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(page.inbox).toEqual([{ files: [], text: '{"paste": true}' }]);
    expect(page.events).toEqual(["16tools:files"]);
  });
});
