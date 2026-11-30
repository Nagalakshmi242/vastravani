"use client";

import { useTranslation } from "@/lib/i18n";

type EmptyStateProps = {
  title?: string;
  body?: string;
};

export function EmptyState({ title, body }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-xl border border-dashed border-taupe bg-warm-white p-8 text-center"
      role="status"
    >
      <p className="text-base font-semibold text-charcoal">{title ?? t("empty.title")}</p>
      <p className="mt-2 text-sm text-charcoal/70">{body ?? t("empty.body")}</p>
    </div>
  );
}
