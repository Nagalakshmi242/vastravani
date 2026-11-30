export const LANGUAGES = [
  {
    code: "te",
    name: "Telugu",
    nativeName: "తెలుగు",
    speechLocale: "te-IN",
  },
  {
    code: "ta",
    name: "Tamil",
    nativeName: "தமிழ்",
    speechLocale: "ta-IN",
  },
  {
    code: "kn",
    name: "Kannada",
    nativeName: "ಕನ್ನಡ",
    speechLocale: "kn-IN",
  },
  {
    code: "en",
    name: "English",
    nativeName: "English",
    speechLocale: "en-IN",
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    speechLocale: "hi-IN",
  },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];

export const DEFAULT_LANGUAGE: LanguageCode = "en";

export const LANGUAGE_STORAGE_KEY = "voiceweaver.locale";

export function isLanguageCode(value: unknown): value is LanguageCode {
  return typeof value === "string" && LANGUAGES.some((lang) => lang.code === value);
}

export function getLanguage(code: LanguageCode) {
  return (
    LANGUAGES.find((lang) => lang.code === code) ??
    LANGUAGES.find((lang) => lang.code === DEFAULT_LANGUAGE)!
  );
}
