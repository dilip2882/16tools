import { describe, expect, it } from "vitest";
import {
  isLanguageCode,
  languageLabel,
  languageOptions,
  LANGUAGES,
  parseLanguage,
} from "./languages";

describe("language list", () => {
  it("starts with auto and lists about twenty common Whisper languages", () => {
    expect(LANGUAGES[0]).toEqual({ code: "auto", label: "Auto" });
    expect(LANGUAGES.length).toBeGreaterThanOrEqual(21);
    const codes = LANGUAGES.map((entry) => entry.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(expect.arrayContaining(["en", "es", "fr", "de", "zh", "ja"]));
  });

  it("validates and defaults unknown languages to auto", () => {
    expect(isLanguageCode("en")).toBe(true);
    expect(isLanguageCode("auto")).toBe(true);
    expect(isLanguageCode("xx")).toBe(false);
    expect(parseLanguage("fr")).toBe("fr");
    expect(parseLanguage("auto")).toBe("auto");
    expect(parseLanguage("xx")).toBe("auto");
    expect(parseLanguage("")).toBe("auto");
    expect(parseLanguage(null)).toBe("auto");
    expect(parseLanguage(undefined)).toBe("auto");
  });

  it("builds select options and labels", () => {
    const options = languageOptions();
    expect(options.auto).toBe("Auto");
    expect(options.zh).toBe("Chinese");
    expect(Object.keys(options)).toHaveLength(LANGUAGES.length);
    expect(languageLabel("de")).toBe("German");
  });
});
