"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { useCart } from "@/components/CartProvider";
import { LanguageSelector } from "@/components/LanguageSelector";
import { MobileNav } from "@/components/MobileNav";
import { SecondaryButton } from "@/components/SecondaryButton";
import { useTranslation } from "@/lib/i18n";
import type { UserRole } from "@/lib/supabase/types";

export type NavbarAuthUser = {
  role: UserRole;
  displayName: string | null;
};

type NavLink = { href: string; label: string };

type NavbarProps = {
  authUser?: NavbarAuthUser | null;
};

function getDashboardHref(role: UserRole): string {
  if (role === "admin") return "/admin";
  if (role === "weaver") return "/weaver";
  return "/customer";
}

export function Navbar({ authUser = null }: NavbarProps) {
  const { t } = useTranslation();
  const { totalCount } = useCart();
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  const links: NavLink[] = [
    { href: "/", label: t("common.home") },
    { href: "/shop", label: t("common.shop") },
    { href: "/weavers", label: t("nav.weavers", "Weavers") },
    { href: "/cart", label: totalCount > 0 ? `${t("cart.nav", "Cart")} (${totalCount})` : t("cart.nav", "Cart") },
    ...(authUser?.role === "customer" ? [{ href: "/orders", label: t("orders.nav", "Orders") }] : []),
    { href: "/custom-order", label: t("common.customOrder") },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);

  const dashboardHref = authUser ? getDashboardHref(authUser.role) : null;
  const dashboardLabel = authUser
    ? authUser.role === "admin"
      ? t("nav.adminDashboard", "Admin")
      : authUser.role === "weaver"
        ? t("nav.weaverDashboard", "Weaver Studio")
        : t("nav.customerDashboard", "Account")
    : "";

  return (
    <header className="sticky top-0 z-40 border-b border-taupe/40 bg-warm-white/95 backdrop-blur">
      <nav
        aria-label={t("nav.mainNavigation")}
        className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6"
      >
        <Link
          href="/"
          className="flex items-center gap-2 rounded-lg font-semibold text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          aria-label={`${t("app.name")} ${t("common.home")}`}
        >
          <span
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-burgundy text-warm-white"
            aria-hidden="true"
          >
            V
          </span>
          <span className="text-lg">{t("app.name")}</span>
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={isActive(link.href) ? "page" : undefined}
                className={
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                  (isActive(link.href) ? "bg-beige text-charcoal" : "text-charcoal hover:bg-beige")
                }
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="hidden items-center gap-3 md:flex">
          <LanguageSelector idSuffix="desktop" />
          {authUser && dashboardHref ? (
            <>
              <Link
                href={dashboardHref}
                aria-current={isActive(dashboardHref) ? "page" : undefined}
                className={
                  "rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                  (isActive(dashboardHref) ? "bg-beige text-charcoal" : "text-charcoal hover:bg-beige")
                }
              >
                {dashboardLabel}
              </Link>
              <form action="/auth/sign-out" method="post">
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy bg-transparent px-4 py-2 text-sm font-semibold text-burgundy transition-colors hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                >
                  {t("common.logout", "Logout")}
                </button>
              </form>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-3 py-2 text-sm font-medium text-charcoal hover:bg-beige focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              >
                {t("common.login")}
              </Link>
              <SecondaryButton href="/register">{t("common.register")}</SecondaryButton>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <LanguageSelector idSuffix="mobile" />
          <button
            type="button"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            aria-label={menuOpen ? t("common.closeMenu") : t("common.openMenu")}
            onClick={() => setMenuOpen((open) => !open)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-taupe text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <span aria-hidden="true">{menuOpen ? "✕" : "☰"}</span>
          </button>
        </div>
      </nav>

      <MobileNav
        id="mobile-nav"
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        links={
          authUser && dashboardHref
            ? [...links, { href: dashboardHref, label: dashboardLabel }]
            : [
                ...links,
                { href: "/login", label: t("common.login") },
                { href: "/register", label: t("common.register") },
              ]
        }
        showLogout={Boolean(authUser)}
        logoutLabel={t("common.logout", "Logout")}
        label={t("nav.mobileNavigation")}
        closeLabel={t("common.closeMenu")}
        isActive={isActive}
      />
    </header>
  );
}
