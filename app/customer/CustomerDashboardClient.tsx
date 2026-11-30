"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import {
  createAddressAction,
  deleteAddressAction,
  updateAddressAction,
  updateCustomerProfileAction,
} from "@/app/customer/actions";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LogoutButton } from "@/components/LogoutButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import { useLanguage, useTranslation } from "@/lib/i18n";
import { LANGUAGES, type LanguageCode } from "@/lib/i18n/languages";
import type { Address, Profile } from "@/lib/supabase/types";

type CustomerDashboardClientProps = {
  email: string | null;
  profile: Profile | null;
  addresses: Address[];
  loadError: string | null;
};

type AddressFormState = {
  address_line: string;
  city: string;
  state: string;
  postal_code: string;
  country: string;
};

const EMPTY_ADDRESS: AddressFormState = {
  address_line: "",
  city: "",
  state: "",
  postal_code: "",
  country: "India",
};

export function CustomerDashboardClient({
  email,
  profile,
  addresses,
  loadError,
}: CustomerDashboardClientProps) {
  const { t } = useTranslation();
  const { setLocale } = useLanguage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Profile form state
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    profile?.preferred_language ?? "en",
  );
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Address form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [addressForm, setAddressForm] = useState<AddressFormState>(EMPTY_ADDRESS);
  const [addressFeedback, setAddressFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  function onProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileFeedback(null);

    startTransition(async () => {
      const res = await updateCustomerProfileAction({
        full_name: fullName,
        phone,
        preferred_language: preferredLanguage,
      });

      if (!res.ok) {
        setProfileFeedback({ type: "error", text: res.error });
        return;
      }

      setLocale(preferredLanguage);
      setProfileFeedback({
        type: "success",
        text: t("customer.profileSaved", "Profile updated."),
      });
      router.refresh();
    });
  }

  function startEdit(addr: Address) {
    setAddressFeedback(null);
    setEditingId(addr.id);
    setAddressForm({
      address_line: addr.address_line,
      city: addr.city,
      state: addr.state,
      postal_code: addr.postal_code,
      country: addr.country,
    });
  }

  function cancelEdit() {
    setEditingId(null);
    setAddressForm(EMPTY_ADDRESS);
  }

  function onAddressSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddressFeedback(null);

    startTransition(async () => {
      const res = editingId
        ? await updateAddressAction(editingId, addressForm)
        : await createAddressAction(addressForm);

      if (!res.ok) {
        setAddressFeedback({ type: "error", text: res.error });
        return;
      }

      setAddressFeedback({
        type: "success",
        text: editingId
          ? t("customer.addressUpdated", "Address updated.")
          : t("customer.addressAdded", "Address added."),
      });
      setEditingId(null);
      setAddressForm(EMPTY_ADDRESS);
      router.refresh();
    });
  }

  function onDeleteAddress(addressId: string) {
    setAddressFeedback(null);
    startTransition(async () => {
      const res = await deleteAddressAction(addressId);
      if (!res.ok) {
        setAddressFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingId === addressId) {
        cancelEdit();
      }
      setAddressFeedback({
        type: "success",
        text: t("customer.addressDeleted", "Address removed."),
      });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">
            {t("customer.title", "Customer account")}
          </h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {t("account.signedInAs", "Signed in as")}{" "}
            <span className="font-medium text-charcoal">
              {profile?.full_name ?? email ?? "—"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <SecondaryButton href="/orders">{t("orders.title", "Your orders")}</SecondaryButton>
          <SecondaryButton href="/cart">{t("cart.nav", "Cart")}</SecondaryButton>
          <LogoutButton />
        </div>
      </div>

      {/* Profile section */}
      <section
        aria-labelledby="customer-profile-heading"
        className="mt-8 rounded-xl border border-taupe/40 bg-warm-white p-6"
      >
        <h2 id="customer-profile-heading" className="text-xl font-semibold text-charcoal">
          {t("customer.profileTitle", "Profile details")}
        </h2>
        <form onSubmit={onProfileSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="customer-full-name" className="block text-sm font-medium text-charcoal">
              {t("auth.name")}
            </label>
            <input
              id="customer-full-name"
              type="text"
              required
              minLength={2}
              maxLength={100}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="customer-phone" className="block text-sm font-medium text-charcoal">
              {t("customer.phone", "Phone")}
            </label>
            <input
              id="customer-phone"
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="customer-language" className="block text-sm font-medium text-charcoal">
              {t("auth.preferredLanguage", "Preferred language")}
            </label>
            <select
              id="customer-language"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as LanguageCode)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.code} value={lang.code} lang={lang.code}>
                  {lang.nativeName} ({lang.name})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end">
            <p className="text-xs text-charcoal/70">
              {t("customer.roleLabel", "Role")}:{" "}
              <span className="font-medium text-charcoal">
                {t(`role.${profile?.role ?? "customer"}`, profile?.role ?? "customer")}
              </span>
            </p>
          </div>

          {profileFeedback ? (
            <p
              role={profileFeedback.type === "error" ? "alert" : "status"}
              className={
                "sm:col-span-2 rounded-lg border p-3 text-sm " +
                (profileFeedback.type === "error"
                  ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
                  : "border-taupe bg-beige/40 text-charcoal")
              }
            >
              {profileFeedback.text}
            </p>
          ) : null}

          <div className="sm:col-span-2">
            <PrimaryButton type="submit" disabled={isPending}>
              {t("common.save", "Save changes")}
            </PrimaryButton>
          </div>
        </form>
      </section>

      {/* Addresses section */}
      <section
        aria-labelledby="customer-addresses-heading"
        className="mt-8 rounded-xl border border-taupe/40 bg-warm-white p-6"
      >
        <h2 id="customer-addresses-heading" className="text-xl font-semibold text-charcoal">
          {t("customer.addressesTitle", "Saved addresses")}
        </h2>

        {loadError ? (
          <div className="mt-4">
            <ErrorState body={loadError} />
          </div>
        ) : addresses.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={t("customer.emptyAddressesTitle", "No saved addresses")}
              body={t("customer.emptyAddressesBody", "Add an address below for future deliveries.")}
            />
          </div>
        ) : (
          <ul className="mt-4 grid gap-4 sm:grid-cols-2">
            {addresses.map((addr) => (
              <li
                key={addr.id}
                className="flex flex-col justify-between rounded-lg border border-taupe/50 bg-beige/20 p-4 text-sm"
              >
                <div>
                  <p className="font-medium text-charcoal">{addr.address_line}</p>
                  <p className="mt-1 text-charcoal/80">
                    {addr.city}, {addr.state} — {addr.postal_code}
                  </p>
                  <p className="text-charcoal/70">{addr.country}</p>
                </div>
                <div className="mt-4 flex flex-wrap gap-2">
                  <SecondaryButton onClick={() => startEdit(addr)} disabled={isPending}>
                    {t("common.edit", "Edit")}
                  </SecondaryButton>
                  <button
                    type="button"
                    onClick={() => onDeleteAddress(addr.id)}
                    disabled={isPending}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                  >
                    {t("common.delete", "Delete")}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={onAddressSubmit} className="mt-6 grid gap-4 border-t border-taupe/30 pt-6 sm:grid-cols-2">
          <h3 className="sm:col-span-2 text-base font-semibold text-charcoal">
            {editingId
              ? t("customer.editAddress", "Edit address")
              : t("customer.addAddress", "Add new address")}
          </h3>

          <div className="sm:col-span-2">
            <label htmlFor="addr-line" className="block text-sm font-medium text-charcoal">
              {t("customer.addressLine", "Address line")}
            </label>
            <input
              id="addr-line"
              type="text"
              required
              minLength={4}
              maxLength={240}
              value={addressForm.address_line}
              onChange={(e) => setAddressForm({ ...addressForm, address_line: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="addr-city" className="block text-sm font-medium text-charcoal">
              {t("customer.city", "City")}
            </label>
            <input
              id="addr-city"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={addressForm.city}
              onChange={(e) => setAddressForm({ ...addressForm, city: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="addr-state" className="block text-sm font-medium text-charcoal">
              {t("customer.state", "State")}
            </label>
            <input
              id="addr-state"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={addressForm.state}
              onChange={(e) => setAddressForm({ ...addressForm, state: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="addr-postal" className="block text-sm font-medium text-charcoal">
              {t("customer.postalCode", "Postal code")}
            </label>
            <input
              id="addr-postal"
              type="text"
              required
              minLength={3}
              maxLength={16}
              value={addressForm.postal_code}
              onChange={(e) => setAddressForm({ ...addressForm, postal_code: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="addr-country" className="block text-sm font-medium text-charcoal">
              {t("customer.country", "Country")}
            </label>
            <input
              id="addr-country"
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={addressForm.country}
              onChange={(e) => setAddressForm({ ...addressForm, country: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          {addressFeedback ? (
            <p
              role={addressFeedback.type === "error" ? "alert" : "status"}
              className={
                "sm:col-span-2 rounded-lg border p-3 text-sm " +
                (addressFeedback.type === "error"
                  ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
                  : "border-taupe bg-beige/40 text-charcoal")
              }
            >
              {addressFeedback.text}
            </p>
          ) : null}

          <div className="sm:col-span-2 flex flex-wrap gap-3">
            <PrimaryButton type="submit" disabled={isPending}>
              {editingId
                ? t("customer.saveAddress", "Update address")
                : t("customer.addAddressSubmit", "Save address")}
            </PrimaryButton>
            {editingId ? (
              <SecondaryButton onClick={cancelEdit} disabled={isPending}>
                {t("common.cancel", "Cancel")}
              </SecondaryButton>
            ) : null}
          </div>
        </form>
      </section>

      <p className="mt-6 text-xs text-charcoal/60">
        {t(
          "customer.deferredNote",
          "Orders, cart, payments, and voice messaging are deferred to a future stage.",
        )}
      </p>
    </div>
  );
}
