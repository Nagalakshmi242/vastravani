"use client";

import { CategoryCard } from "@/components/CategoryCard";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ProductCard } from "@/components/ProductCard";
import { SecondaryButton } from "@/components/SecondaryButton";
import { VoiceAssistant } from "@/components/VoiceAssistant";
import type { PublicProductItem, PublicWeaverSummary } from "@/lib/catalogue/queries";
import { useTranslation } from "@/lib/i18n";
import type { Category } from "@/lib/supabase/types";

type HomeShowcaseProps = {
  configured: boolean;
  categoriesError: string | null;
  productsError: string | null;
  weaversError: string | null;
  categories: Category[];
  products: PublicProductItem[];
  weavers: PublicWeaverSummary[];
};

const STEPS = ["home.how.step1", "home.how.step2", "home.how.step3", "home.how.step4"] as const;

export function HomeShowcase({
  configured,
  categoriesError,
  productsError,
  weaversError,
  categories,
  products,
  weavers,
}: HomeShowcaseProps) {
  const { t } = useTranslation();

  return (
    <div>
      {/* Hero */}
      <section className="border-b border-taupe/30 bg-gradient-to-br from-beige/50 via-warm-white to-warm-white">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:py-24">
          <span className="inline-flex rounded-full border border-taupe bg-warm-white px-3 py-1 text-xs font-medium text-charcoal">
            {t("hero.badge")}
          </span>
          <h1 className="mt-5 max-w-3xl text-4xl font-semibold tracking-tight text-charcoal sm:text-5xl">
            {t("hero.title")}
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-charcoal/80">{t("hero.subtitle")}</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <PrimaryButton href="/shop">{t("hero.exploreCta")}</PrimaryButton>
            <SecondaryButton href="/custom-order">{t("hero.customCta")}</SecondaryButton>
          </div>
          {!configured ? (
            <p className="mt-6 rounded-lg border border-taupe/50 bg-warm-white px-3 py-2 text-xs text-charcoal/80">
              {t(
                "catalogue.notConfigured",
                "Supabase is not configured. Connect .env.local and apply migrations to load live categories, weavers, and products.",
              )}
            </p>
          ) : null}
        </div>
      </section>

      {/* Categories */}
      <section
        aria-labelledby="categories-heading"
        className="mx-auto max-w-7xl px-4 py-14 sm:px-6"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="categories-heading" className="text-2xl font-semibold text-charcoal">
              {t("home.categories.title")}
            </h2>
            <p className="mt-2 max-w-2xl text-sm text-charcoal/70">
              {t("home.categories.subtitle")}
            </p>
          </div>
          <SecondaryButton href="/shop">{t("common.viewAll")}</SecondaryButton>
        </div>
        <div className="mt-6">
          {categoriesError ? (
            <ErrorState body={categoriesError} />
          ) : categories.length === 0 ? (
            <EmptyState
              title={t("catalogue.emptyCategoriesTitle", "No active categories yet")}
              body={t(
                "catalogue.emptyCategoriesBody",
                "Categories added by an administrator will appear here.",
              )}
            />
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {categories.map((category) => (
                <CategoryCard key={category.id} category={category} />
              ))}
            </div>
          )}
        </div>
        <p className="mt-4 text-xs text-charcoal/60">{t("home.categories.dynamicNote")}</p>
      </section>

      {/* Featured products */}
      <section aria-labelledby="featured-heading" className="border-y border-taupe/30 bg-beige/20">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2 id="featured-heading" className="text-2xl font-semibold text-charcoal">
                {t("home.featured.title")}
              </h2>
              <p className="mt-2 text-sm text-charcoal/70">{t("home.featured.subtitle")}</p>
            </div>
            <SecondaryButton href="/shop">{t("common.viewAll")}</SecondaryButton>
          </div>
          <div className="mt-6">
            {productsError ? (
              <ErrorState body={productsError} />
            ) : products.length === 0 ? (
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
        </div>
      </section>

      {/* How it works */}
      <section aria-labelledby="how-heading" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h2 id="how-heading" className="text-2xl font-semibold text-charcoal">
          {t("home.how.title")}
        </h2>
        <p className="mt-2 text-sm text-charcoal/70">{t("home.how.subtitle")}</p>
        <ol className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((key, index) => (
            <li key={key} className="rounded-xl border border-taupe/40 bg-warm-white p-5">
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-burgundy text-sm font-semibold text-warm-white"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <h3 className="mt-3 text-base font-semibold text-charcoal">{t(`${key}.title`)}</h3>
              <p className="mt-1 text-sm text-charcoal/70">{t(`${key}.body`)}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Voice */}
      <section aria-labelledby="voice-heading" className="border-y border-taupe/30 bg-beige/20">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 id="voice-heading" className="text-2xl font-semibold text-charcoal">
            {t("home.voice.title")}
          </h2>
          <p className="mt-3 max-w-3xl text-sm text-charcoal/80">{t("home.voice.body")}</p>
          <p className="mt-3 text-xs font-medium text-charcoal/60">{t("home.voice.noPipeline")}</p>
          <VoiceAssistant />
        </div>
      </section>

      {/* Verified weavers */}
      <section aria-labelledby="weavers-heading" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="weavers-heading" className="text-2xl font-semibold text-charcoal">
              {t("home.weavers.title")}
            </h2>
            <p className="mt-2 text-sm text-charcoal/70">{t("home.weavers.subtitle")}</p>
          </div>
          <SecondaryButton href="/weavers">{t("common.viewAll")}</SecondaryButton>
        </div>
        <div className="mt-6">
          {weaversError ? (
            <ErrorState body={weaversError} />
          ) : weavers.length === 0 ? (
            <EmptyState
              title={t("catalogue.emptyWeaversTitle", "No verified weavers yet")}
              body={t(
                "catalogue.emptyWeaversBody",
                "Verified weavers approved by an administrator will appear here.",
              )}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {weavers.map((weaver) => (
                <article
                  key={weaver.id}
                  className="rounded-xl border border-taupe/40 bg-warm-white p-5"
                >
                  <span className="inline-flex rounded-md bg-beige px-2 py-0.5 text-xs font-medium text-burgundy">
                    {t("weaver.verified")}
                  </span>
                  <h3 className="mt-2 text-base font-semibold text-charcoal">
                    {weaver.business_name ?? t("weaver.verifiedBadge", "Verified Weaver")}
                  </h3>
                  {weaver.location ? (
                    <p className="mt-1 text-sm text-charcoal/70">{weaver.location}</p>
                  ) : null}
                  {weaver.experience_years !== null ? (
                    <p className="mt-1 text-xs text-charcoal/70">
                      {t("weaver.experienceLabel", "Experience")}: {weaver.experience_years}{" "}
                      {t("weaver.yearsUnit", "years")}
                    </p>
                  ) : null}
                  <SecondaryButton href={`/weavers/${weaver.user_id}`} className="mt-4 w-full">
                    {t("weaver.viewProducts")}
                  </SecondaryButton>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

