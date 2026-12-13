import { describe, expect, test } from "vite-plus/test";

import { isModifiedClick, isPaletteHotkey } from "./palette-trigger";

const keyEvent = (
  overrides: Partial<{
    key: string;
    ctrlKey: boolean;
    metaKey: boolean;
    altKey: boolean;
    shiftKey: boolean;
  }> = {},
) => ({
  key: "k",
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...overrides,
});

const clickEvent = (
  overrides: Partial<{
    button: number;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey: boolean;
    altKey: boolean;
  }> = {},
) => ({
  button: 0,
  ctrlKey: false,
  metaKey: false,
  shiftKey: false,
  altKey: false,
  ...overrides,
});

describe("isPaletteHotkey", () => {
  test("Ctrl+K and Cmd+K open the palette", () => {
    expect(isPaletteHotkey(keyEvent({ ctrlKey: true }))).toBe(true);
    expect(isPaletteHotkey(keyEvent({ metaKey: true }))).toBe(true);
  });

  test("an uppercase K (CapsLock) still matches", () => {
    expect(isPaletteHotkey(keyEvent({ ctrlKey: true, key: "K" }))).toBe(true);
  });

  test("plain K without a modifier does not", () => {
    expect(isPaletteHotkey(keyEvent())).toBe(false);
  });

  test("Alt and Shift variants do not hijack the browser or devtools shortcut", () => {
    expect(isPaletteHotkey(keyEvent({ ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isPaletteHotkey(keyEvent({ ctrlKey: true, altKey: true }))).toBe(false);
  });
});

describe("isModifiedClick", () => {
  test("a plain primary left click is not modified", () => {
    expect(isModifiedClick(clickEvent())).toBe(false);
  });

  test("modifier keys and non-primary buttons are modified", () => {
    expect(isModifiedClick(clickEvent({ ctrlKey: true }))).toBe(true);
    expect(isModifiedClick(clickEvent({ metaKey: true }))).toBe(true);
    expect(isModifiedClick(clickEvent({ shiftKey: true }))).toBe(true);
    expect(isModifiedClick(clickEvent({ altKey: true }))).toBe(true);
    expect(isModifiedClick(clickEvent({ button: 1 }))).toBe(true);
    expect(isModifiedClick(clickEvent({ button: 2 }))).toBe(true);
  });
});
