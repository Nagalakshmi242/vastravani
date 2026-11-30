"use client";

import Link from "next/link";

type MobileNavLink = { href: string; label: string };

type MobileNavProps = {
  id: string;
  open: boolean;
  onClose: () => void;
  links: MobileNavLink[];
  showLogout?: boolean;
  logoutLabel?: string;
  label: string;
  closeLabel: string;
  isActive: (href: string) => boolean;
};

export function MobileNav({
  id,
  open,
  onClose,
  links,
  showLogout = false,
  logoutLabel = "Logout",
  label,
  closeLabel,
  isActive,
}: MobileNavProps) {
  if (!open) return null;

  return (
    <div
      id={id}
      className="border-t border-taupe/40 bg-warm-white md:hidden"
      role="region"
      aria-label={label}
    >
      <ul className="mx-auto flex max-w-7xl flex-col gap-1 px-4 py-3 sm:px-6">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              onClick={onClose}
              aria-current={isActive(link.href) ? "page" : undefined}
              className={
                "block min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                (isActive(link.href) ? "bg-beige text-charcoal" : "text-charcoal hover:bg-beige")
              }
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between gap-3 px-4 pb-3 sm:px-6">
        {showLogout ? (
          <form action="/auth/sign-out" method="post">
            <button
              type="submit"
              onClick={onClose}
              className="min-h-[44px] rounded-lg border border-burgundy px-4 py-2 text-sm font-semibold text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {logoutLabel}
            </button>
          </form>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] text-sm font-medium text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          {closeLabel}
        </button>
      </div>
    </div>
  );
}
