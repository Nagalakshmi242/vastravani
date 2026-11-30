"use client";

import { PrimaryButton } from "@/components/PrimaryButton";
import { useTranslation } from "@/lib/i18n";

type ErrorStateProps = {
  title?: string;
  body?: string;
  titleKey?: string;
  bodyKey?: string;
  onRetry?: () => void;
};

export function ErrorState({ title, body, titleKey, bodyKey, onRetry }: ErrorStateProps) {
  const { t } = useTranslation();
  const resolvedTitle = titleKey ? t(titleKey, title ?? t("error.title")) : title ?? t("error.title");
  const resolvedBody = bodyKey ? t(bodyKey, body ?? t("error.body")) : body ?? t("error.body");
  return (
    <div
      className="rounded-xl border border-burgundy/40 bg-warm-white p-8 text-center"
      role="alert"
    >
      <p className="text-base font-semibold text-charcoal">{resolvedTitle}</p>
      <p className="mt-2 text-sm text-charcoal/70">{resolvedBody}</p>
      {onRetry ? (
        <div className="mt-4">
          <PrimaryButton onClick={onRetry}>{t("error.retry")}</PrimaryButton>
        </div>
      ) : null}
    </div>
  );
}
