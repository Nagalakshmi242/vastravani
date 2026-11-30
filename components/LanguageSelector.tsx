"use client";

import type { ChangeEvent } from "react";

import { useTranslation } from "@/lib/i18n";
import { isLanguageCode, type LanguageCode } from "@/lib/i18n/languages";

type LanguageSelectorProps = {
  idSuffix?: string;
};

export function LanguageSelector({ idSuffix = "default" }: LanguageSelectorProps) {
  const { t, locale, setLocale, languages } = useTranslation();
  const selectId = `language-selector-${idSuffix}`;

  function onChange(event: ChangeEvent<HTMLSelectElement>) {
    const value = event.target.value;
    if (isLanguageCode(value)) {
      setLocale(value as LanguageCode);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <label htmlFor={selectId} className="sr-only">
        {t("common.language")}
      </label>
      <select
        id={selectId}
        name="language"
        value={locale}
        onChange={onChange}
        aria-label={t("common.language")}
        className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
      >
        {languages.map((lang) => (
          <option key={lang.code} value={lang.code} lang={lang.code}>
            {lang.nativeName}
          </option>
        ))}
      </select>
    </div>
  );
}
