"use client";

import { PrimaryButton } from "@/components/PrimaryButton";
import { useTranslation } from "@/lib/i18n";

export default function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-2xl px-4 py-16 text-center sm:px-6">
      <h1 className="text-3xl font-semibold text-charcoal">{t("notFound.title")}</h1>
      <p className="mt-3 text-sm text-charcoal/70">{t("notFound.body")}</p>
      <div className="mt-6">
        <PrimaryButton href="/">{t("notFound.cta")}</PrimaryButton>
      </div>
    </div>
  );
}
