"use client";

import Link from "next/link";

import { EmptyState } from "@/components/EmptyState";
import { ProductCard } from "@/components/ProductCard";
import type { PublicProductItem, PublicWeaverSummary } from "@/lib/catalogue/queries";
import { useTranslation } from "@/lib/i18n";

type WeaverPublicViewProps = {
  weaver: PublicWeaverSummary;
  products: PublicProductItem[];
};

export function WeaverPublicView({ weaver, products }: WeaverPublicViewProps) {
  const { t } = useTranslation();

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <nav aria-label={t("nav.breadcrumb", "Breadcrumb")} className="text-sm text-charcoal/70">
        <Link
          href="/shop"
          className="hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          {t("common.shop")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{weaver.business_name ?? t("weaver.verifiedBadge", "Verified Weaver")}</span>
      </nav>

      <header className="mt-4 rounded-xl border border-taupe/40 bg-warm-white p-6">
        <span className="inline-flex rounded-md bg-beige px-2 py-1 text-xs font-medium text-burgundy">
          {t("weaver.verified")}
        </span>
        <h1 className="mt-3 text-3xl font-semibold text-charcoal">
          {weaver.business_name ?? t("weaver.verifiedBadge", "Verified Weaver")}
        </h1>
        {weaver.location ? (
          <p className="mt-2 text-sm text-charcoal/70">
            <span className="font-medium">{t("weaver.region")}: </span>
            {weaver.location}
          </p>
        ) : null}
        {weaver.experience_years !== null ? (
          <p className="mt-1 text-sm text-charcoal/70">
            <span className="font-medium">{t("weaver.experienceLabel", "Experience")}: </span>
            {weaver.experience_years} {t("weaver.yearsUnit", "years")}
          </p>
        ) : null}
        {weaver.description ? (
          <p className="mt-3 whitespace-pre-line text-sm text-charcoal/80">{weaver.description}</p>
        ) : null}
      </header>

      <section aria-labelledby="weaver-products-heading" className="mt-10">
        <h2 id="weaver-products-heading" className="text-2xl font-semibold text-charcoal">
          {t("weaver.viewProducts")}
        </h2>
        <div className="mt-4">
          {products.length === 0 ? (
            <EmptyState
              title={t("catalogue.emptyProductsTitle", "No active products published yet")}
              body={t(
                "catalogue.emptyProductsBody",
                "Published listings from verified weavers will appear here.",
              )}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

