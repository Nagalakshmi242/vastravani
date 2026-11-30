"use client";

import { SecondaryButton } from "@/components/SecondaryButton";
import { useTranslation } from "@/lib/i18n";

export default function CustomOrderPage() {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <span className="inline-flex rounded-md bg-beige px-2 py-1 text-xs font-medium text-charcoal">
        {t("common.placeholder")}
      </span>
      <h1 className="mt-3 text-3xl font-semibold text-charcoal">{t("customOrder.title")}</h1>
      <p className="mt-3 text-lg text-charcoal/80">{t("customOrder.subtitle")}</p>
      <p className="mt-4 text-sm text-charcoal/70">{t("customOrder.placeholder")}</p>
      <ul className="mt-4 list-inside list-disc space-y-1 text-sm text-charcoal/70">
        <li>{t("customOrder.notice")}</li>
        <li>{t("customOrder.noVoice")}</li>
        <li>{t("customOrder.sampleNote")}</li>
      </ul>
      <div className="mt-6">
        <SecondaryButton href="/shop">{t("common.shop")}</SecondaryButton>
      </div>
    </div>
  );
}
