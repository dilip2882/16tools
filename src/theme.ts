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
 * Inline in `<head>`, before the stylesheet: it themes `<html>` before first paint, so a
 * prerendered page never flashes the wrong theme, and it owns the toggle (`[data-theme-toggle]`),
 * so the control costs no JavaScript chunk and works before hydration. It also marks a browser
 * that cannot read the clipboard (`data-nopaste`), which hides the kit's paste buttons.
 * It mirrors `nextTheme` and `resolveTheme`; their tests run it.
 */
export const THEME_SCRIPT = `(function () {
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
  document.addEventListener("click", function (event) {
    if (!(event.target instanceof Element) || !event.target.closest("[data-theme-toggle]")) return;
    mode = modes[(modes.indexOf(mode) + 1) % modes.length];
    try {
      if (mode === "system") localStorage.removeItem(key);
      else localStorage.setItem(key, mode);
    } catch (error) {}
    apply();
  });
  try {
    if (!navigator.clipboard.read) root.dataset.nopaste = "";
  } catch (error) {
    root.dataset.nopaste = "";
  }
})();`;
