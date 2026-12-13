import { m } from "#/i18n/messages";

/**
 * Plain markup: `THEME_SCRIPT` (src/theme.ts) handles the click, and the stylesheet shows the
 * icon and label of the mode on `<html data-theme-mode>`, so the control works before hydration.
 * The icons are CSS masks: as JSX they would land in every page's JavaScript.
 */
export function ThemeToggle() {
  return (
    <button
      type="button"
      data-theme-toggle=""
      title={m.theme__switch()}
      className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
    >
      <span className="sr-only">{m.theme__switch()}</span>
      <span data-theme-icon="system">
        <span className="sr-only">{m.theme__system()}</span>
      </span>
      <span data-theme-icon="light">
        <span className="sr-only">{m.theme__light()}</span>
      </span>
      <span data-theme-icon="dark">
        <span className="sr-only">{m.theme__dark()}</span>
      </span>
    </button>
  );
}
