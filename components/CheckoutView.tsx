"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useTransition, type FormEvent } from "react";

import { useCart } from "@/components/CartProvider";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import { createAddressAction } from "@/app/customer/actions";
import { createCustomerOrderAction } from "@/app/orders/actions";
import type { PublicProductItem } from "@/lib/catalogue/queries";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { Address } from "@/lib/supabase/types";

type CheckoutViewProps = {
  customerName: string | null;
  customerEmail: string | null;
  addresses: Address[];
};

export function CheckoutView({
  customerName,
  customerEmail,
  addresses,
}: CheckoutViewProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const { items, clearCart } = useCart();
  const [isPending, startTransition] = useTransition();

  const [selectedAddressId, setSelectedAddressId] = useState<string>(addresses[0]?.id ?? "");
  const [notes, setNotes] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [idempotencyKey] = useState<string>(() =>
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `vw-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );

  // Live product verification
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveProducts, setLiveProducts] = useState<PublicProductItem[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Inline new address form
  const [showNewAddress, setShowNewAddress] = useState(addresses.length === 0);
  const [newAddress, setNewAddress] = useState({
    address_line: "",
    city: "",
    state: "",
    postal_code: "",
    country: "India",
  });
  const [addressError, setAddressError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedAddressId && addresses[0]?.id) {
      setSelectedAddressId(addresses[0].id);
    }
  }, [addresses, selectedAddressId]);

  const productIdsKey = useMemo(
    () => items.map((i) => i.productId).sort().join(","),
    [items],
  );

  useEffect(() => {
    const ids = items.map((i) => i.productId);
    if (ids.length === 0) {
      setLiveProducts([]);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setLoadError(null);

    fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: ids }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        return (await res.json()) as { products: PublicProductItem[] };
      })
      .then((data) => {
        if (!cancelled) setLiveProducts(data.products);
      })
      .catch(() => {
        if (!cancelled) setLoadError(t("cart.loadError", "Could not verify product prices."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productIdsKey, items, t]);

  const productMap = useMemo(
    () => new Map(liveProducts.map((p) => [p.id, p])),
    [liveProducts],
  );

  const lines = useMemo(
    () =>
      items
        .map((entry) => {
          const product = productMap.get(entry.productId);
          return product ? { entry, product } : null;
        })
        .filter((row): row is { entry: (typeof items)[number]; product: PublicProductItem } =>
          Boolean(row),
        ),
    [items, productMap],
  );

  const hasUnavailable = !loading && items.length > lines.length;
  const totalPaise = useMemo(
    () => lines.reduce((sum, { entry, product }) => sum + product.price * entry.quantity, 0),
    [lines],
  );

  function onSaveNewAddress(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAddressError(null);
    startTransition(async () => {
      const res = await createAddressAction(newAddress);
      if (!res.ok) {
        setAddressError(res.error);
        return;
      }
      setShowNewAddress(false);
      setNewAddress({ address_line: "", city: "", state: "", postal_code: "", country: "India" });
      router.refresh();
    });
  }

  function onConfirmOrder() {
    setSubmitError(null);
    if (!selectedAddressId) {
      setSubmitError(t("checkout.selectAddressError", "Please select or add a delivery address."));
      return;
    }
    if (!reviewed) {
      setSubmitError(t("checkout.reviewRequired", "Please confirm that you have reviewed your order summary."));
      return;
    }
    if (hasUnavailable || lines.length === 0) {
      setSubmitError(t("cart.unavailableNotice", "Please remove unavailable items in your cart first."));
      return;
    }

    startTransition(async () => {
      const res = await createCustomerOrderAction({
        addressId: selectedAddressId,
        idempotencyKey,
        notes,
        items: lines.map(({ entry }) => ({
          productId: entry.productId,
          quantity: entry.quantity,
        })),
      });

      if (!res.ok) {
        setSubmitError(res.error);
        return;
      }

      clearCart();
      router.push(`/orders/${res.orderId}`);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">{t("checkout.title", "Checkout")}</h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {customerName ?? customerEmail ?? ""} ·{" "}
            {t("checkout.sandboxBadge", "Sandbox / Test Mode")}
          </p>
        </div>
        <SecondaryButton href="/cart">{t("checkout.backToCart", "Back to cart")}</SecondaryButton>
      </div>

      {items.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("cart.emptyTitle", "Your cart is empty")}
            body={t("cart.emptyBody", "Explore handloom products in the shop and add items to your cart.")}
          />
        </div>
      ) : loading ? (
        <div className="mt-6">
          <LoadingState />
        </div>
      ) : loadError ? (
        <div className="mt-6">
          <ErrorState body={loadError} />
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {/* Delivery address */}
            <section
              aria-labelledby="checkout-address-heading"
              className="rounded-xl border border-taupe/40 bg-warm-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 id="checkout-address-heading" className="text-lg font-semibold text-charcoal">
                  {t("checkout.addressHeading", "1. Delivery address")}
                </h2>
                <button
                  type="button"
                  onClick={() => setShowNewAddress((s) => !s)}
                  className="text-xs font-semibold text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                >
                  {showNewAddress
                    ? t("common.cancel", "Cancel")
                    : t("customer.addAddress", "Add new address")}
                </button>
              </div>

              {addresses.length > 0 ? (
                <div className="mt-4 space-y-2">
                  {addresses.map((addr) => (
                    <label
                      key={addr.id}
                      className={
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm " +
                        (selectedAddressId === addr.id
                          ? "border-burgundy bg-beige/30"
                          : "border-taupe/50 bg-warm-white")
                      }
                    >
                      <input
                        type="radio"
                        name="deliveryAddress"
                        value={addr.id}
                        checked={selectedAddressId === addr.id}
                        onChange={() => setSelectedAddressId(addr.id)}
                        className="mt-1 h-4 w-4 text-burgundy focus-visible:ring-2 focus-visible:ring-burgundy"
                      />
                      <span>
                        <span className="block font-medium text-charcoal">{addr.address_line}</span>
                        <span className="text-xs text-charcoal/75">
                          {addr.city}, {addr.state} — {addr.postal_code}, {addr.country}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              ) : null}

              {showNewAddress ? (
                <form onSubmit={onSaveNewAddress} className="mt-4 grid gap-3 border-t border-taupe/30 pt-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="chk-addr-line" className="block text-xs font-medium text-charcoal">
                      {t("customer.addressLine", "Address line")}
                    </label>
                    <input
                      id="chk-addr-line"
                      type="text"
                      required
                      minLength={4}
                      maxLength={240}
                      value={newAddress.address_line}
                      onChange={(e) => setNewAddress({ ...newAddress, address_line: e.target.value })}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-addr-city" className="block text-xs font-medium text-charcoal">
                      {t("customer.city", "City")}
                    </label>
                    <input
                      id="chk-addr-city"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={newAddress.city}
                      onChange={(e) => setNewAddress({ ...newAddress, city: e.target.value })}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-addr-state" className="block text-xs font-medium text-charcoal">
                      {t("customer.state", "State")}
                    </label>
                    <input
                      id="chk-addr-state"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={newAddress.state}
                      onChange={(e) => setNewAddress({ ...newAddress, state: e.target.value })}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-addr-postal" className="block text-xs font-medium text-charcoal">
                      {t("customer.postalCode", "Postal code")}
                    </label>
                    <input
                      id="chk-addr-postal"
                      type="text"
                      required
                      minLength={3}
                      maxLength={16}
                      value={newAddress.postal_code}
                      onChange={(e) => setNewAddress({ ...newAddress, postal_code: e.target.value })}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label htmlFor="chk-addr-country" className="block text-xs font-medium text-charcoal">
                      {t("customer.country", "Country")}
                    </label>
                    <input
                      id="chk-addr-country"
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={newAddress.country}
                      onChange={(e) => setNewAddress({ ...newAddress, country: e.target.value })}
                      className="mt-1 min-h-[42px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm"
                    />
                  </div>
                  {addressError ? (
                    <p role="alert" className="sm:col-span-2 text-xs text-burgundy">
                      {addressError}
                    </p>
                  ) : null}
                  <div className="sm:col-span-2">
                    <PrimaryButton type="submit" disabled={isPending}>
                      {t("customer.addAddressSubmit", "Save address")}
                    </PrimaryButton>
                  </div>
                </form>
              ) : null}
            </section>

            {/* Delivery note & items */}
            <section
              aria-labelledby="checkout-items-heading"
              className="rounded-xl border border-taupe/40 bg-warm-white p-5"
            >
              <h2 id="checkout-items-heading" className="text-lg font-semibold text-charcoal">
                {t("checkout.itemsHeading", "2. Review items")}
              </h2>

              {hasUnavailable ? (
                <p role="alert" className="mt-3 text-sm text-burgundy">
                  {t("cart.unavailableNotice", "Some items in your cart are unavailable. Return to cart to remove them.")}
                </p>
              ) : null}

              <ul className="mt-3 divide-y divide-taupe/30">
                {lines.map(({ entry, product }) => (
                  <li key={product.id} className="flex items-center justify-between py-3 text-sm">
                    <div>
                      <p className="font-medium text-charcoal">{product.name}</p>
                      <p className="text-xs text-charcoal/70">
                        {formatINR(product.price)} × {entry.quantity}
                        {product.weaverBusinessName ? ` · ${product.weaverBusinessName}` : ""}
                      </p>
                    </div>
                    <span className="font-semibold text-charcoal">
                      {formatINR(product.price * entry.quantity)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-4">
                <label htmlFor="checkout-notes" className="block text-xs font-medium text-charcoal">
                  {t("checkout.notesLabel", "Optional delivery note")}
                </label>
                <textarea
                  id="checkout-notes"
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                />
              </div>
            </section>
          </div>

          <aside className="h-fit rounded-xl border border-taupe/40 bg-warm-white p-5">
            <h2 className="text-lg font-semibold text-charcoal">
              {t("checkout.summaryHeading", "3. Order confirmation")}
            </h2>
            <div className="mt-4 flex items-center justify-between border-b border-taupe/30 pb-3 text-sm">
              <span>{t("cart.total", "Order total")}</span>
              <span className="text-xl font-semibold text-charcoal">{formatINR(totalPaise)}</span>
            </div>

            <label className="mt-4 flex cursor-pointer items-start gap-2 text-xs text-charcoal/85">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => setReviewed(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-taupe text-burgundy focus-visible:ring-2 focus-visible:ring-burgundy"
              />
              <span>
                {t(
                  "checkout.reviewConfirmText",
                  "I have reviewed my delivery address, items, and total amount. Server-verified totals apply.",
                )}
              </span>
            </label>

            {submitError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-burgundy/40 bg-burgundy/5 p-3 text-xs text-charcoal"
              >
                {submitError}
              </p>
            ) : null}

            <div className="mt-5">
              <PrimaryButton
                onClick={onConfirmOrder}
                disabled={isPending || hasUnavailable || lines.length === 0 || !reviewed}
                className="w-full"
              >
                {isPending
                  ? t("checkout.placingOrder", "Creating order…")
                  : t("checkout.placeOrder", "Place order & proceed to payment")}
              </PrimaryButton>
            </div>
            <p className="mt-3 text-xs text-charcoal/65">
              {t(
                "checkout.sandboxNotice",
                "Uses Razorpay Sandbox (test mode only). No real money is charged.",
              )}
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
