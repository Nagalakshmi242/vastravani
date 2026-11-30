"use client";

import { useMemo, useState } from "react";

import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { SecondaryButton } from "@/components/SecondaryButton";
import { filterPublicWeavers } from "@/lib/catalogue/discovery";
import type { PublicWeaverSummary } from "@/lib/catalogue/queries";
import { useTranslation } from "@/lib/i18n";

type WeaversDirectoryProps = {
  configured: boolean;
  error: string | null;
  weavers: PublicWeaverSummary[];
};

export function WeaversDirectory({ configured, error, weavers }: WeaversDirectoryProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => filterPublicWeavers(weavers, query), [weavers, query]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div>
        <h1 className="text-3xl font-semibold text-charcoal">
          {t("weavers.directoryTitle", "Verified handloom weavers")}
        </h1>
        <p className="mt-2 max-w-2xl text-sm text-charcoal/70">
          {t(
            "weavers.directorySubtitle",
            "Discover verified artisan weavers and explore their handwoven collections.",
          )}
        </p>
      </div>

      {!configured ? (
        <p className="mt-4 rounded-lg border border-taupe/50 bg-beige/30 px-3 py-2 text-xs text-charcoal/80">
          {t(
            "catalogue.notConfigured",
            "Supabase is not configured. Connect .env.local and apply migrations to load live categories, weavers, and products.",
          )}
        </p>
      ) : null}

      <div className="mt-6 flex flex-col gap-3 rounded-xl border border-taupe/40 bg-warm-white p-4 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="weaver-directory-search" className="block text-sm font-medium text-charcoal">
            {t("weavers.searchLabel", "Search weavers by name, craft, or region")}
          </label>
          <input
            id="weaver-directory-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("weavers.searchPlaceholder", "e.g. Pochampally, Kanchipuram, silk")}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          />
        </div>
        {query ? (
          <SecondaryButton onClick={() => setQuery("")}>
            {t("common.clear", "Clear")}
          </SecondaryButton>
        ) : null}
      </div>

      <div className="mt-6">
        {error ? (
          <ErrorState body={error} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={
              query.trim()
                ? t("weavers.noMatchesTitle", "No matching weavers found")
                : t("catalogue.emptyWeaversTitle", "No verified weavers yet")
            }
            body={
              query.trim()
                ? t("weavers.noMatchesBody", "Try clearing the search or searching another region.")
                : t(
                    "catalogue.emptyWeaversBody",
                    "Verified weavers approved by an administrator will appear here.",
                  )
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((weaver) => (
              <article
                key={weaver.id}
                className="flex flex-col rounded-xl border border-taupe/40 bg-warm-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex rounded-md bg-beige px-2 py-0.5 text-xs font-medium text-burgundy">
                    {t("weaver.verified")}
                  </span>
                  {typeof weaver.activeProductCount === "number" ? (
                    <span className="text-xs font-medium text-charcoal/70">
                      {weaver.activeProductCount}{" "}
                      {t("weavers.activeListings", "active listings")}
                    </span>
                  ) : null}
                </div>
                <h2 className="mt-3 text-lg font-semibold text-charcoal">
                  {weaver.business_name ?? t("weaver.verifiedBadge", "Verified Weaver")}
                </h2>
                {weaver.location ? (
                  <p className="mt-1 text-sm text-charcoal/75">{weaver.location}</p>
                ) : null}
                {weaver.experience_years !== null ? (
                  <p className="mt-1 text-xs text-charcoal/70">
                    {t("weaver.experienceLabel", "Experience")}: {weaver.experience_years}{" "}
                    {t("weaver.yearsUnit", "years")}
                  </p>
                ) : null}
                {weaver.description ? (
                  <p className="mt-2 line-clamp-3 text-xs text-charcoal/80">{weaver.description}</p>
                ) : null}
                <div className="mt-auto pt-4">
                  <SecondaryButton href={`/weavers/${weaver.user_id}`} className="w-full">
                    {t("weaver.viewProducts")}
                  </SecondaryButton>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
