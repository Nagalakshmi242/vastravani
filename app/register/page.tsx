"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { PrimaryButton } from "@/components/PrimaryButton";
import { useTranslation } from "@/lib/i18n";
import { isValidBusinessName, isValidEmail, isValidFullName, isValidLocation, isValidPassword } from "@/lib/auth/validation";
import { LANGUAGES, type LanguageCode } from "@/lib/i18n/languages";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export default function RegisterPage() {
  const { t, locale, setLocale } = useTranslation();
  const router = useRouter();

  const [accountType, setAccountType] = useState<"customer" | "weaver">("customer");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(locale);
  const [businessName, setBusinessName] = useState("");
  const [location, setLocation] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSuccess(null);

    // Client-side validation; server + database also enforce. No `role` is submitted.
    if (!isValidFullName(fullName)) {
      setError(t("auth.error.name", "Please enter a full name (2–100 characters)."));
      return;
    }
    if (!isValidEmail(email)) {
      setError(t("auth.error.email", "Please enter a valid email address."));
      return;
    }
    if (!isValidPassword(password)) {
      setError(t("auth.error.password", "Password must be 8–72 characters."));
      return;
    }
    if (accountType === "weaver") {
      if (!isValidBusinessName(businessName)) {
        setError(t("auth.error.businessName", "Please enter a business name (2–120 characters)."));
        return;
      }
      if (!isValidLocation(location)) {
        setError(t("auth.error.location", "Location must be 200 characters or fewer."));
        return;
      }
    }
    if (!isSupabaseConfigured()) {
      setError(t("auth.error.notConfigured", "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local."));
      return;
    }

    setLoading(true);
    try {
      const supabase = createBrowserSupabaseClient();
      const origin = typeof window !== "undefined" ? window.location.origin : process.env.NEXT_PUBLIC_SITE_URL ?? "";
      const nextPath = accountType === "weaver" ? "/weaver" : "/customer";

      // `requested_account_type` is NOT `role`. No admin can be created. Public registration never creates admin.
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(nextPath)}`,
          data: {
            full_name: fullName.trim(),
            preferred_language: preferredLanguage,
            requested_account_type: accountType, // customer|weaver only; never admin
            business_name: accountType === "weaver" ? businessName.trim() : null,
            location: accountType === "weaver" ? location.trim() : null,
          },
        },
      });

      if (signUpError) {
        const lowerMsg = signUpError.message.toLowerCase();
        if (lowerMsg.includes("already registered") || lowerMsg.includes("already exists")) {
          setError(
            t(
              "auth.error.duplicate",
              "An account with this email already exists. Please log in instead.",
            ),
          );
        } else {
          setError(
            signUpError.message || t("auth.error.generic", "Could not create account. Please try again."),
          );
        }
        return;
      }

      // Supabase anti-enumeration returns a user with empty identities if email already exists when confirmation is on.
      if (
        !data.session &&
        data.user &&
        Array.isArray(data.user.identities) &&
        data.user.identities.length === 0
      ) {
        setError(
          t(
            "auth.error.duplicateOrConfirm",
            "An account with this email may already exist. Try logging in or check your email.",
          ),
        );
        return;
      }

      // Safe: role assigned by DB trigger; weaver verification_status starts pending. No profile role from browser.
      setLocale(preferredLanguage);

      if (data.session) {
        setSuccess(t("auth.success.created", "Account created. Redirecting…"));
        router.push(nextPath);
        router.refresh();
        return;
      }

      setSuccess(
        t(
          "auth.success.checkEmail",
          "Account created. Check your email to confirm, then log in. Weaver verification starts as pending.",
        ),
      );
      // Keep `data.user` unused in UI; don't claim session. Could router.push('/login?registered=1') but not required.
    } catch {
      setError(t("auth.error.generic", "Could not create account. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <h1 className="text-3xl font-semibold text-charcoal">{t("auth.register.title")}</h1>
      <p className="mt-2 text-sm text-charcoal/70">{t("auth.register.subtitle")}</p>

      <form
        onSubmit={onSubmit}
        className="mt-6 space-y-4 rounded-xl border border-taupe/40 bg-warm-white p-6"
        aria-describedby="register-notice"
      >
        <div>
          <label htmlFor="register-account-type" className="block text-sm font-medium text-charcoal">
            {t("auth.accountType", "Account type")}
          </label>
          <select
            id="register-account-type"
            value={accountType}
            onChange={(e) => setAccountType(e.target.value === "weaver" ? "weaver" : "customer")}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <option value="customer">{t("auth.customer", "Customer")}</option>
            <option value="weaver">{t("auth.weaver", "Weaver")}</option>
          </select>
        </div>

        <div>
          <label htmlFor="register-name" className="block text-sm font-medium text-charcoal">
            {t("auth.name")}
          </label>
          <input
            id="register-name"
            name="name"
            type="text"
            autoComplete="name"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          />
        </div>

        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-charcoal">
            {t("auth.email")}
          </label>
          <input
            id="register-email"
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
          <label htmlFor="register-password" className="block text-sm font-medium text-charcoal">
            {t("auth.password")}
          </label>
          <input
            id="register-password"
            name="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            maxLength={72}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          />
        </div>

        <div>
          <label htmlFor="register-language" className="block text-sm font-medium text-charcoal">
            {t("auth.preferredLanguage", "Preferred language")}
          </label>
          <select
            id="register-language"
            value={preferredLanguage}
            onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
            className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            {LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code} lang={lang.code}>
                {lang.nativeName}
              </option>
            ))}
          </select>
        </div>

        {accountType === "weaver" ? (
          <>
            <div>
              <label htmlFor="register-business-name" className="block text-sm font-medium text-charcoal">
                {t("auth.businessName", "Business name")}
              </label>
              <input
                id="register-business-name"
                name="businessName"
                type="text"
                autoComplete="organization"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
            </div>
            <div>
              <label htmlFor="register-location" className="block text-sm font-medium text-charcoal">
                {t("auth.location", "Location")}
              </label>
              <input
                id="register-location"
                name="location"
                type="text"
                autoComplete="address-level2"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
            </div>
          </>
        ) : null}

        {error ? (
          <p role="alert" className="rounded-lg border border-burgundy/40 bg-burgundy/5 p-3 text-sm text-charcoal">
            {error}
          </p>
        ) : null}
        {success ? (
          <p role="status" className="rounded-lg border border-taupe/40 bg-beige/30 p-3 text-sm text-charcoal">
            {success}
          </p>
        ) : null}

        <PrimaryButton type="submit" className="w-full" disabled={loading}>
          {loading ? t("auth.creating", "Creating account…") : t("auth.register.submit")}
        </PrimaryButton>
      </form>

      <div
        id="register-notice"
        className="mt-4 space-y-1 rounded-lg border border-taupe/40 bg-beige/30 p-3 text-xs text-charcoal/70"
      >
        <p>{t("auth.notice.realAuth", "Uses Supabase Auth. You must apply migrations and use real Supabase credentials; this is not tested live here.")}</p>
        <p>{t("auth.notice.noAdmin", "Public registration never creates an admin. Weaver verification starts pending.")}</p>
        {!isSupabaseConfigured() ? (
          <p>{t("auth.error.notConfigured", "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in .env.local.")}</p>
        ) : null}
      </div>

      <p className="mt-6 text-center text-sm text-charcoal/70">
        {t("auth.register.haveAccount")}{" "}
        <Link
          href="/login"
          className="font-semibold text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          {t("common.login")}
        </Link>
      </p>
    </div>
  );
}
