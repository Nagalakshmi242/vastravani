"use client";

import { useTranslation } from "@/lib/i18n";

type LoadingStateProps = { title?: string; body?: string };

export function LoadingState({ title, body }: LoadingStateProps) {
  const { t } = useTranslation();
  return (
    <div
      className="rounded-xl border border-taupe/40 bg-warm-white p-8 text-center"
      role="status"
      aria-live="polite"
    >
      <p className="text-base font-semibold text-charcoal">{title ?? t("loading.title")}</p>
      <p className="mt-2 text-sm text-charcoal/70">{body ?? t("loading.body")}</p>
    </div>
  );
}
