"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { CategoryCard } from "@/components/CategoryCard";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { ProductCard } from "@/components/ProductCard";
import { SecondaryButton } from "@/components/SecondaryButton";
import { VoiceAssistant } from "@/components/VoiceAssistant";
import {
  SHOP_PAGE_SIZE,
  extractDistinctMaterials,
  extractDistinctWeavers,
  filterAndSortPublicProducts,
  paginateItems,
  type ShopSortKey,
} from "@/lib/catalogue/discovery";
import type { PublicProductItem } from "@/lib/catalogue/queries";
import { useTranslation } from "@/lib/i18n";
import type { Category } from "@/lib/supabase/types";
import {
  isSpeechRecognitionSupported,
  startSingleUtteranceRecognition,
  type SpeechRecognitionErrorKind,
} from "@/lib/voice/speech";

type ShopBrowserProps = {
  configured: boolean;
  categoriesError: string | null;
  productsError: string | null;
  categories: Category[];
  products: PublicProductItem[];
  initialCategory?: string;
};

export function ShopBrowser({
  configured,
  categoriesError,
  productsError,
  categories,
  products,
  initialCategory,
}: ShopBrowserProps) {
  const { t, locale } = useTranslation();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>(initialCategory ?? "all");
  const [material, setMaterial] = useState<string>("all");
  const [weaverId, setWeaverId] = useState<string>("all");
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [customisableOnly, setCustomisableOnly] = useState<boolean>(false);
  const [sort, setSort] = useState<ShopSortKey>("newest");
  const [page, setPage] = useState<number>(1);

  // Voice search state
  const [voiceSupported, setVoiceSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [voiceDraft, setVoiceDraft] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const stopVoiceRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setVoiceSupported(isSpeechRecognitionSupported());
    return () => {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
    };
  }, []);

  const materials = useMemo(() => extractDistinctMaterials(products), [products]);
  const weavers = useMemo(() => extractDistinctWeavers(products), [products]);

  function mapVoiceError(kind: SpeechRecognitionErrorKind): string {
    switch (kind) {
      case "unsupported":
        return t(
          "voice.search.unsupported",
          "Voice search is not supported in this browser. Use the text search box instead.",
        );
      case "permissionDenied":
        return t(
          "voice.search.permissionDenied",
          "Microphone permission was denied. Allow microphone access or use text search.",
        );
      case "networkError":
        return t(
          "voice.search.networkError",
          "Speech service network error. Please try again or use text search.",
        );
      case "noSpeech":
        return t(
          "voice.search.noSpeech",
          "No speech was detected. Please try speaking again or use text search.",
        );
      default:
        return t(
          "voice.search.genericError",
          "Could not capture speech. Please try again or use text search.",
        );
    }
  }

  function onToggleVoiceSearch() {
    setVoiceError(null);
    if (listening) {
      stopVoiceRef.current?.();
      stopVoiceRef.current = null;
      setListening(false);
      return;
    }

    const stopFn = startSingleUtteranceRecognition({
      locale,
      onTranscript: (transcript) => {
        setVoiceDraft(transcript);
      },
      onError: (kind) => {
        if (kind === "unsupported") setVoiceSupported(false);
        setVoiceError(mapVoiceError(kind));
      },
      onEnd: () => {
        stopVoiceRef.current = null;
        setListening(false);
      },
    });

    if (stopFn) {
      stopVoiceRef.current = stopFn;
      setListening(true);
    }
  }

  function onApplyVoiceSearch() {
    setQuery(voiceDraft.trim());
    setSort("relevance");
    setPage(1);
    setVoiceDraft("");
  }

  function onClearVoiceDraft() {
    setVoiceDraft("");
    setVoiceError(null);
  }

  function resetAllFilters() {
    setQuery("");
    setCategory("all");
    setMaterial("all");
    setWeaverId("all");
    setMinPrice("");
    setMaxPrice("");
    setCustomisableOnly(false);
    setSort("newest");
    setPage(1);
    setVoiceDraft("");
    setVoiceError(null);
  }

  const hasActiveFilters = Boolean(
    query.trim() ||
      category !== "all" ||
      material !== "all" ||
      weaverId !== "all" ||
      minPrice.trim() ||
      maxPrice.trim() ||
      customisableOnly,
  );

  const filtered = useMemo(
    () =>
      filterAndSortPublicProducts(products, {
        query,
        categorySlug: category,
        material,
        weaverId,
        minPriceRupees: minPrice,
        maxPriceRupees: maxPrice,
        customisableOnly,
        sort,
      }),
    [products, query, category, material, weaverId, minPrice, maxPrice, customisableOnly, sort],
  );

  const paged = useMemo(
    () => paginateItems(filtered, page, SHOP_PAGE_SIZE),
    [filtered, page],
  );

  return (
    <div>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">{t("shop.title")}</h1>
          <p className="mt-2 text-sm text-charcoal/70">{t("shop.subtitle")}</p>
        </div>
        <SecondaryButton href="/weavers">
          {t("weavers.browseLink", "Browse verified weavers")}
        </SecondaryButton>
      </div>

      {!configured ? (
        <p className="mt-4 rounded-lg border border-taupe/50 bg-beige/30 px-3 py-2 text-xs text-charcoal/80">
          {t(
            "catalogue.notConfigured",
            "Supabase is not configured. Connect .env.local and apply migrations to load live categories, weavers, and products.",
          )}
        </p>
      ) : null}

      {/* Search, Voice Search, and Multi-Filters */}
      <div className="mt-6 space-y-4 rounded-xl border border-taupe/40 bg-warm-white p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label htmlFor="shop-search" className="block text-sm font-medium text-charcoal">
              {t("shop.searchLabel")}
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id="shop-search"
                type="search"
                value={query}
                onChange={(e) => {
                  const next = e.target.value;
                  setQuery(next);
                  setPage(1);
                  if (next.trim() && sort === "newest") setSort("relevance");
                }}
                placeholder={t("common.searchPlaceholder")}
                className="min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setPage(1);
                    if (sort === "relevance") setSort("newest");
                  }}
                  aria-label={t("shop.clearSearch", "Clear search")}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border border-taupe bg-warm-white px-3 py-2 text-xs font-medium text-charcoal hover:bg-beige focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                >
                  {t("common.clear", "Clear")}
                </button>
              ) : null}
              <button
                type="button"
                onClick={onToggleVoiceSearch}
                disabled={!voiceSupported && !listening}
                aria-pressed={listening}
                aria-label={
                  listening
                    ? t("voice.search.micStop", "Stop voice search")
                    : t("voice.search.micStart", "Start voice search")
                }
                title={
                  listening
                    ? t("voice.search.micStop", "Stop voice search")
                    : t("voice.search.micStart", "Start voice search")
                }
                className={
                  "inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:cursor-not-allowed disabled:opacity-50 " +
                  (listening
                    ? "border-burgundy bg-burgundy text-warm-white"
                    : "border-burgundy bg-warm-white text-burgundy hover:bg-burgundy hover:text-warm-white")
                }
              >
                <span aria-hidden="true">{listening ? "■" : "🎙️"}</span>
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="shop-category" className="block text-sm font-medium text-charcoal">
              {t("shop.categoryLabel")}
            </label>
            <select
              id="shop-category"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value);
                setPage(1);
              }}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <option value="all">{t("common.all")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="shop-sort" className="block text-sm font-medium text-charcoal">
              {t("shop.sortLabel")}
            </label>
            <select
              id="shop-sort"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as ShopSortKey);
                setPage(1);
              }}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <option value="newest">{t("shop.sort.newest")}</option>
              <option value="relevance">{t("shop.sort.relevance", "Relevance")}</option>
              <option value="priceLow">{t("shop.sort.priceLow")}</option>
              <option value="priceHigh">{t("shop.sort.priceHigh")}</option>
            </select>
          </div>
        </div>

        <div className="grid gap-3 border-t border-taupe/30 pt-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="shop-material" className="block text-xs font-medium text-charcoal">
              {t("product.material")}
            </label>
            <select
              id="shop-material"
              value={material}
              onChange={(e) => {
                setMaterial(e.target.value);
                setPage(1);
              }}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-1.5 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <option value="all">{t("common.all")}</option>
              {materials.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="shop-weaver" className="block text-xs font-medium text-charcoal">
              {t("product.weaver")}
            </label>
            <select
              id="shop-weaver"
              value={weaverId}
              onChange={(e) => {
                setWeaverId(e.target.value);
                setPage(1);
              }}
              className="mt-1 min-h-[40px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-1.5 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <option value="all">{t("common.all")}</option>
              {weavers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="shop-min-price" className="block text-xs font-medium text-charcoal">
              {t("shop.minPrice", "Min price (INR)")}
            </label>
            <input
              id="shop-min-price"
              type="text"
              inputMode="decimal"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(1);
              }}
              placeholder="0"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-1.5 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="shop-max-price" className="block text-xs font-medium text-charcoal">
              {t("shop.maxPrice", "Max price (INR)")}
            </label>
            <input
              id="shop-max-price"
              type="text"
              inputMode="decimal"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(1);
              }}
              placeholder="10000"
              className="mt-1 min-h-[40px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-1.5 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div className="flex items-end gap-2">
            <label className="flex min-h-[40px] cursor-pointer items-center gap-2 text-xs font-medium text-charcoal">
              <input
                type="checkbox"
                checked={customisableOnly}
                onChange={(e) => {
                  setCustomisableOnly(e.target.checked);
                  setPage(1);
                }}
                className="h-4 w-4 rounded border-taupe text-burgundy focus-visible:ring-2 focus-visible:ring-burgundy"
              />
              <span>{t("shop.customisableOnly", "Customisable only")}</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-charcoal/70">
          <span>
            {t("shop.resultsCount", "Showing")} {paged.totalItems}{" "}
            {t("shop.productsLabel", "active products")}
          </span>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={resetAllFilters}
              className="font-semibold text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {t("shop.resetFilters", "Reset all filters")}
            </button>
          ) : null}
        </div>

        {listening ? (
          <p role="status" aria-live="polite" className="text-xs font-medium text-burgundy">
            {t("voice.search.listening", "Listening… speak now, then review and apply search.")}
          </p>
        ) : null}

        {voiceError ? (
          <p role="alert" className="text-xs text-burgundy">
            {voiceError}
          </p>
        ) : null}

        {voiceDraft ? (
          <div className="flex flex-col gap-2 rounded-lg border border-taupe/50 bg-beige/25 p-3 sm:flex-row sm:items-center">
            <label htmlFor="voice-search-draft" className="text-xs font-medium text-charcoal">
              {t("voice.search.recognizedLabel", "Recognized speech:")}
            </label>
            <input
              id="voice-search-draft"
              type="text"
              value={voiceDraft}
              onChange={(e) => setVoiceDraft(e.target.value)}
              className="min-h-[38px] flex-1 rounded-lg border border-taupe bg-warm-white px-2.5 py-1 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
            <div className="flex flex-wrap gap-2">
              <PrimaryButton onClick={onApplyVoiceSearch}>
                {t("voice.search.applySearch", "Apply search")}
              </PrimaryButton>
              <SecondaryButton onClick={onClearVoiceDraft}>
                {t("voice.search.clearVoice", "Clear")}
              </SecondaryButton>
            </div>
          </div>
        ) : null}
      </div>

      {/* Products */}
      <div className="mt-6">
        {productsError ? (
          <ErrorState body={productsError} />
        ) : paged.totalItems === 0 ? (
          <EmptyState
            title={
              products.length === 0
                ? t("catalogue.emptyProductsTitle", "No active products published yet")
                : t("shop.emptyTitle")
            }
            body={
              products.length === 0
                ? t(
                    "catalogue.emptyProductsBody",
                    "Published listings from verified weavers will appear here.",
                  )
                : t("shop.emptyBody")
            }
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {paged.items.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>

            {paged.totalPages > 1 ? (
              <nav
                aria-label={t("shop.paginationLabel", "Product catalogue pages")}
                className="mt-8 flex items-center justify-center gap-3"
              >
                <SecondaryButton
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={paged.page <= 1}
                >
                  {t("shop.prevPage", "Previous")}
                </SecondaryButton>
                <span className="text-sm text-charcoal/80">
                  {t("shop.pageLabel", "Page")} {paged.page} / {paged.totalPages}
                </span>
                <SecondaryButton
                  onClick={() => setPage((p) => Math.min(paged.totalPages, p + 1))}
                  disabled={paged.page >= paged.totalPages}
                >
                  {t("shop.nextPage", "Next")}
                </SecondaryButton>
              </nav>
            ) : null}
          </>
        )}
      </div>

      {/* Dynamic category note + categories grid */}
      <section aria-labelledby="shop-categories-heading" className="mt-12">
        <h2 id="shop-categories-heading" className="text-xl font-semibold text-charcoal">
          {t("home.categories.title")}
        </h2>
        <p className="mt-1 text-xs text-charcoal/60">{t("home.categories.dynamicNote")}</p>
        {categoriesError ? (
          <div className="mt-4">
            <ErrorState body={categoriesError} />
          </div>
        ) : categories.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={t("catalogue.emptyCategoriesTitle", "No active categories yet")}
              body={t(
                "catalogue.emptyCategoriesBody",
                "Categories added by an administrator will appear here.",
              )}
            />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categories.map((cat) => (
              <CategoryCard key={cat.id} category={cat} />
            ))}
          </div>
        )}
        <div className="mt-4">
          <SecondaryButton href="/custom-order">{t("common.customOrder")}</SecondaryButton>
        </div>
      </section>

      {/* Voice assistant section */}
      <section aria-labelledby="shop-voice-assistant-heading" className="mt-12">
        <h2 id="shop-voice-assistant-heading" className="sr-only">
          {t("voice.assistant.title", "Voice catalogue assistant")}
        </h2>
        <VoiceAssistant />
      </section>
    </div>
  );
}
