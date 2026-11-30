"use client";

import Link from "next/link";

import { useTranslation } from "@/lib/i18n";
import type { LanguageCode } from "@/lib/i18n/languages";

export type CategoryCardItem = {
  id: string;
  slug: string;
  name: string;
  nameI18n?: Partial<Record<LanguageCode, string>>;
  isSample?: boolean;
};

type CategoryCardProps = {
  category: CategoryCardItem;
};

export function CategoryCard({ category }: CategoryCardProps) {
  const { t, locale } = useTranslation();
  const name = category.nameI18n?.[locale] ?? category.name;

  return (
    <Link
      href={`/shop?category=${encodeURIComponent(category.slug)}`}
      className="group flex flex-col items-start rounded-xl border border-taupe/40 bg-warm-white p-4 transition-colors hover:border-burgundy hover:bg-beige/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
    >
      <span
        className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-beige text-burgundy"
        aria-hidden="true"
      >
        ✦
      </span>
      <span className="mt-3 text-base font-semibold text-charcoal group-hover:text-burgundy">
        {name}
      </span>
      {category.isSample ? (
        <span className="mt-1 text-xs font-medium text-charcoal/60">{t("common.sampleData")}</span>
      ) : null}
    </Link>
  );
}
