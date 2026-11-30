"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  DEFAULT_LANGUAGE,
  LANGUAGE_STORAGE_KEY,
  LANGUAGES,
  isLanguageCode,
  type LanguageCode,
} from "./languages";

import enMessages from "./messages/en.json";
import hiMessages from "./messages/hi.json";
import knMessages from "./messages/kn.json";
import taMessages from "./messages/ta.json";
import teMessages from "./messages/te.json";

export type Messages = Record<string, string>;

const MESSAGES: Record<LanguageCode, Messages> = {
  en: enMessages,
  hi: hiMessages,
  kn: knMessages,
  ta: taMessages,
  te: teMessages,
};

export type TranslateFunction = (key: string, fallback?: string) => string;

export type LanguageContextValue = {
  locale: LanguageCode;
  setLocale: (locale: LanguageCode) => void;
  t: TranslateFunction;
  languages: typeof LANGUAGES;
};

const DEFAULT_CONTEXT: LanguageContextValue = {
  locale: DEFAULT_LANGUAGE,
  setLocale: () => undefined,
  t: (key, fallback) => fallback ?? key,
  languages: LANGUAGES,
};

export const LanguageContext = createContext<LanguageContextValue>(DEFAULT_CONTEXT);

function getNested(table: Messages, key: string): string | undefined {
  return table[key];
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LanguageCode>(DEFAULT_LANGUAGE);

  // Read persisted choice on the client only to avoid hydration mismatches.
  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (stored && isLanguageCode(stored)) {
        setLocaleState(stored);
      }
    } catch {
      // localStorage may be unavailable; fall back to default language.
    }
  }, []);

  // Keep <html lang> in sync for accessibility and browser features (not translation).
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: LanguageCode) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    } catch {
      // ignore persistence failure; in-memory state still updates
    }
  }, []);

  const t = useCallback<TranslateFunction>(
    (key, fallback) => {
      const table = MESSAGES[locale] ?? MESSAGES[DEFAULT_LANGUAGE];
      return getNested(table, key) ?? getNested(MESSAGES[DEFAULT_LANGUAGE], key) ?? fallback ?? key;
    },
    [locale],
  );

  const value = useMemo<LanguageContextValue>(
    () => ({ locale, setLocale, t, languages: LANGUAGES }),
    [locale, setLocale, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
