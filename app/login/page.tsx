"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { PrimaryButton } from "@/components/PrimaryButton";
import { useTranslation } from "@/lib/i18n";
import { safeNextPath } from "@/lib/auth/validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { UserRole } from "@/lib/supabase/types";

export default function LoginPage() {
  const { t } = useTranslation();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [next, setNext] = useState<string | null>(null);

  // Read `next` and `error` once on mount without useSearchParams (avoids Suspense requirement).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const value = params.get("next");
    setNext(value ? safeNextPath(value, "/") : null);
    if (params.get("error") === "auth_callback_failed") {
      setError(
        t(
          "auth.error.callbackFailed",
          "Could not complete email confirmation or sign-in link. Please log in again.",
        ),
      );
    }
  }, [t]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError(t("auth.error.invalid", "Please enter a valid email and password."));
      return;
    }

    if (!isSupabaseConfigured()) {
      setError(t("auth.error.notConfigured", "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local."));
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (signInError) {
        setError(signInError.message || t("auth.error.invalid", "Invalid login credentials."));
        return;
      }

      // Determine role from the database profile, not from browser input.
      const {
        data: { user },
      } = await supabase.auth.getUser();

      let role: UserRole = "customer";
      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", user.id)
          .maybeSingle();
        if (profile?.role === "admin" || profile?.role === "weaver" || profile?.role === "customer") {
          role = profile.role;
        }
      }

      const target = safeNextPath(next, role === "admin" ? "/admin" : role === "weaver" ? "/weaver" : "/customer");
      router.push(target);
      router.refresh();
    } catch {
      setError(t("auth.error.generic", "Could not log in. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold text-charcoal">{t("auth.login.title")}</h1>
      <p className="mt-2 text-sm text-charcoal/70">{t("auth.login.subtitle")}</p>

      <form
        onSubmit={onSubmit}
        className="mt-6 space-y-4 rounded-xl border border-taupe/40 bg-warm-white p-6"
        aria-describedby="login-notice"
      >
        <div>
          <label htmlFor="login-email" className="block text-sm font-medium text-charcoal">
            {t("auth.email")}
          </label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          />
        </div>
        <div>
          <label htmlFor="login-password" className="block text-sm font-medium text-charcoal">
            {t("auth.password")}
          </label>
          <input
            id="login-password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          />
        </div>

        {error ? (
          <p role="alert" className="rounded-lg border border-burgundy/40 bg-burgundy/5 p-3 text-sm text-charcoal">
            {error}
          </p>
        ) : null}

        <PrimaryButton type="submit" className="w-full" disabled={loading}>
          {loading ? t("auth.loggingIn", "Logging in…") : t("auth.login.submit")}
        </PrimaryButton>
      </form>

      <div
        id="login-notice"
        className="mt-4 space-y-1 rounded-lg border border-taupe/40 bg-beige/30 p-3 text-xs text-charcoal/70"
      >
        <p>{t("auth.notice.realAuth", "Uses Supabase Auth. You must apply migrations and use real Supabase credentials; this is not tested live here.")}</p>
        {!isSupabaseConfigured() ? (
          <p>{t("auth.error.notConfigured", "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.")}</p>
        ) : null}
      </div>

      <p className="mt-6 text-center text-sm text-charcoal/70">
        {t("auth.login.noAccount")}{" "}
        <Link
          href="/register"
          className="font-semibold text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          {t("common.register")}
        </Link>
      </p>
    </div>
  );
}
