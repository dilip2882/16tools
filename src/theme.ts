export const THEME_MODES = ["system", "light", "dark"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];
export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "16tools:theme";

/** The toggle's order: System → Light → Dark → System. */
export function nextTheme(mode: ThemeMode): ThemeMode {
  return THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length] ?? "system";
}

export function resolveTheme(mode: ThemeMode, prefersDark: boolean): Theme {
  if (mode === "system") return prefersDark ? "dark" : "light";
  return mode;
}

/**
 * Inline in `<head>`: it themes `<html>` before first paint, so a prerendered page never flashes
 * the wrong theme. It also owns two controls, so they cost no JavaScript chunk and work before
 * hydration: the theme toggle (`[data-theme-toggle]`) and, below 1024 px, the nav toggle
 * (`[data-nav-toggle]`), which opens the sidebar (`[data-nav]`) as a drawer by setting
 * `html[data-nav-open]`; the backdrop, a link in it or Escape closes it. And it marks a browser
 * that cannot read the clipboard (`data-nopaste`), which hides the kit's paste buttons.
 * It mirrors `nextTheme` and `resolveTheme`; their tests run it.
 */
export const BOOT_SCRIPT = `(function () {
  var root = document.documentElement;
  var key = ${JSON.stringify(THEME_STORAGE_KEY)};
  var modes = ${JSON.stringify(THEME_MODES)};
  var media = matchMedia("(prefers-color-scheme: dark)");
  function stored() {
    try {
      var value = localStorage.getItem(key);
      return modes.indexOf(value) > 0 ? value : "system";
    } catch (error) {
      return "system";
    }
  }
  var mode = stored();
  function apply() {
    var theme = mode === "dark" || (mode === "system" && media.matches) ? "dark" : "light";
    root.dataset.theme = theme;
    root.dataset.themeMode = mode;
    root.classList.toggle("dark", theme === "dark");
    root.style.colorScheme = theme;
  }
  apply();
  media.addEventListener("change", apply);
  addEventListener("storage", function (event) {
    if (event.key === key) {
      mode = stored();
      apply();
    }
  });
  function setNav(open) {
    if (open) root.dataset.navOpen = "";
    else delete root.dataset.navOpen;
    var toggles = document.querySelectorAll("[data-nav-toggle]");
    for (var i = 0; i < toggles.length; i++) toggles[i].setAttribute("aria-expanded", String(open));
    var first = open && document.querySelector("[data-nav] a");
    if (first) first.focus();
  }
  document.addEventListener("click", function (event) {
    var target = event.target instanceof Element ? event.target : null;
    if (!target) return;
    if (target.closest("[data-theme-toggle]")) {
      mode = modes[(modes.indexOf(mode) + 1) % modes.length];
      try {
        if (mode === "system") localStorage.removeItem(key);
        else localStorage.setItem(key, mode);
      } catch (error) {}
      apply();
    } else if (target.closest("[data-nav-toggle]")) {
      setNav(!("navOpen" in root.dataset));
    } else if ("navOpen" in root.dataset && target.closest("[data-nav-backdrop], [data-nav] a")) {
      setNav(false);
    }
  });
  document.addEventListener("keydown", function (event) {
    if (event.key !== "Escape" || !("navOpen" in root.dataset)) return;
    setNav(false);
    var toggle = document.querySelector("[data-nav-toggle]");
    if (toggle) toggle.focus();
  });
  try {
    if (!navigator.clipboard.read) root.dataset.nopaste = "";
  } catch (error) {
    root.dataset.nopaste = "";
  }
})();`;
