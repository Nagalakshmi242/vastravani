"use client";

import { useTranslation } from "@/lib/i18n";

/** Server-rendered logout form; works without extra client JS. */
export function LogoutButton() {
  const { t } = useTranslation();

  return (
    <form action="/auth/sign-out" method="post">
      <button
        type="submit"
        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy bg-transparent px-5 py-2.5 text-sm font-semibold text-burgundy transition-colors hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy focus-visible:ring-offset-2 focus-visible:ring-offset-warm-white"
      >
        {t("common.logout", "Logout")}
      </button>
    </form>
  );
}
