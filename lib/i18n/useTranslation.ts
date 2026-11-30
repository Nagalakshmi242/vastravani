"use client";

import { useLanguage } from "./LanguageProvider";

export function useTranslation() {
  const { t, locale, setLocale, languages } = useLanguage();
  return { t, locale, setLocale, languages };
}
