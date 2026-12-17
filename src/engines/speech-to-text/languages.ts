/** The Whisper language codes offered in the picker: auto plus common languages. */
export const LANGUAGES = [
  { code: "auto", label: "Auto" },
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "nl", label: "Dutch" },
  { code: "ru", label: "Russian" },
  { code: "uk", label: "Ukrainian" },
  { code: "pl", label: "Polish" },
  { code: "tr", label: "Turkish" },
  { code: "ar", label: "Arabic" },
  { code: "hi", label: "Hindi" },
  { code: "zh", label: "Chinese" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "id", label: "Indonesian" },
  { code: "vi", label: "Vietnamese" },
  { code: "sv", label: "Swedish" },
  { code: "cs", label: "Czech" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export function isLanguageCode(value: string): value is LanguageCode {
  return LANGUAGES.some((entry) => entry.code === value);
}

export function parseLanguage(value: string | null | undefined): LanguageCode {
  if (value && isLanguageCode(value)) return value;
  return "auto";
}

export function languageLabel(code: LanguageCode): string {
  return LANGUAGES.find((entry) => entry.code === code)?.label ?? "Auto";
}

/** Field options keyed by code, for the language menu. */
export function languageOptions() {
  const options: Record<string, string> = {};
  for (const entry of LANGUAGES) options[entry.code] = entry.label;
  return options;
}
