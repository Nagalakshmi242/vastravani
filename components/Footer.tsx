"use client";

import Link from "next/link";

import { LANGUAGES } from "@/lib/i18n";
import { useTranslation } from "@/lib/i18n";

type FooterProps = {
  configured?: boolean;
};

export function Footer({ configured = false }: FooterProps) {
  const { t } = useTranslation();

  return (
    <footer className="border-t border-taupe/40 bg-beige/30">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3">
        <div>
          <p className="text-lg font-semibold text-charcoal">{t("app.name")}</p>
          <p className="mt-2 text-sm text-charcoal/80">{t("footer.tagline")}</p>
          <p className="mt-3 text-xs text-charcoal/70">
            {configured
              ? t(
                  "footer.connectedNote",
                  "Connected to Supabase for authentication and live catalogue. Payments and shipping are deferred to a future stage.",
                )
              : t("footer.notConnected")}
          </p>
        </div>

        <nav aria-label={t("footer.navigation")}>
          <p className="text-sm font-semibold text-charcoal">{t("footer.navigation")}</p>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href="/"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.home")}
              </Link>
            </li>
            <li>
              <Link
                href="/shop"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.shop")}
              </Link>
            </li>
            <li>
              <Link
                href="/weavers"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("nav.weavers", "Weavers")}
              </Link>
            </li>
            <li>
              <Link
                href="/cart"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("cart.nav", "Cart")}
              </Link>
            </li>
            <li>
              <Link
                href="/custom-order"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.customOrder")}
              </Link>
            </li>
            <li>
              <Link
                href="/login"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.login")}
              </Link>
            </li>
            <li>
              <Link
                href="/register"
                className="text-charcoal/80 hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.register")}
              </Link>
            </li>
          </ul>
        </nav>

        <div>
          <p className="text-sm font-semibold text-charcoal">{t("footer.languages")}</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {LANGUAGES.map((lang) => (
              <li key={lang.code}>
                <span
                  lang={lang.code}
                  className="rounded-md bg-warm-white px-2 py-1 text-xs text-charcoal/80"
                >
                  {lang.nativeName}
                </span>
              </li>
            ))}
          </ul>
          {!configured ? (
            <p className="mt-4 text-xs text-charcoal/70">{t("footer.sampleData")}</p>
          ) : null}
        </div>
      </div>
      <div className="border-t border-taupe/30 px-4 py-4 text-center text-xs text-charcoal/70 sm:px-6">
        {t("footer.rights")}
      </div>
    </footer>
  );
}
