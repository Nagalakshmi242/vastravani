"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { useCart } from "@/components/CartProvider";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LoadingState } from "@/components/LoadingState";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import type { PublicProductItem } from "@/lib/catalogue/queries";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { MAX_CART_LINE_QTY } from "@/lib/orders/cart";

export function CartView() {
  const { t } = useTranslation();
  const { items, setQuantity, removeItem, clearCart } = useCart();

  const [loading, setLoading] = useState(false);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [liveProducts, setLiveProducts] = useState<PublicProductItem[]>([]);

  const productIdsKey = useMemo(
    () => items.map((i) => i.productId).sort().join(","),
    [items],
  );

  useEffect(() => {
    const ids = items.map((i) => i.productId);
    if (ids.length === 0) {
      setLiveProducts([]);
      setError(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/cart/items", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ productIds: ids }),
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Failed");
        return (await res.json()) as { configured: boolean; products: PublicProductItem[] };
      })
      .then((data) => {
        if (cancelled) return;
        setConfigured(data.configured);
        setLiveProducts(data.products);
      })
      .catch(() => {
        if (cancelled) return;
        setError(t("cart.loadError", "Could not verify current product prices from database."));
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

  const availableLines = useMemo(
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

  const unavailableEntries = useMemo(
    () => (loading ? [] : items.filter((entry) => !productMap.has(entry.productId))),
    [items, productMap, loading],
  );

  const subtotalPaise = useMemo(
    () =>
      availableLines.reduce((sum, { entry, product }) => sum + product.price * entry.quantity, 0),
    [availableLines],
  );

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">{t("cart.title", "Shopping cart")}</h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {t("cart.subtitle", "Live prices and availability are verified against the catalogue.")}
          </p>
        </div>
        <SecondaryButton href="/shop">{t("common.shop")}</SecondaryButton>
      </div>

      {!configured ? (
        <p className="mt-4 rounded-lg border border-taupe/50 bg-beige/30 p-3 text-xs text-charcoal/80">
          {t("catalogue.notConfigured")}
        </p>
      ) : null}

      <div className="mt-6">
        {items.length === 0 ? (
          <EmptyState
            title={t("cart.emptyTitle", "Your cart is empty")}
            body={t("cart.emptyBody", "Explore handloom products in the shop and add items to your cart.")}
          />
        ) : loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState body={error} />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-4 lg:col-span-2">
              {unavailableEntries.length > 0 ? (
                <div
                  role="alert"
                  className="rounded-xl border border-burgundy/40 bg-burgundy/5 p-4 text-sm text-charcoal"
                >
                  <p className="font-semibold">
                    {t(
                      "cart.unavailableNotice",
                      "Some items in your cart are currently unavailable or unpublished and cannot be ordered.",
                    )}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {unavailableEntries.map((entry) => (
                      <button
                        key={entry.productId}
                        type="button"
                        onClick={() => removeItem(entry.productId)}
                        className="rounded-lg border border-burgundy/50 bg-warm-white px-3 py-1 text-xs font-medium text-burgundy hover:bg-burgundy hover:text-warm-white"
                      >
                        {t("cart.removeUnavailable", "Remove unavailable item")}
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}

              {availableLines.map(({ entry, product }) => {
                const img = product.images.find((i) => Boolean(i.signedUrl));
                const lineSubtotal = product.price * entry.quantity;
                return (
                  <article
                    key={product.id}
                    className="flex flex-col gap-4 rounded-xl border border-taupe/40 bg-warm-white p-4 sm:flex-row sm:items-center"
                  >
                    <div className="relative h-24 w-32 shrink-0 overflow-hidden rounded-lg bg-beige">
                      {img?.signedUrl ? (
                        <Image
                          src={img.signedUrl}
                          alt={img.alt_text || product.name}
                          fill
                          sizes="128px"
                          className="object-cover"
                          unoptimized
                        />
                      ) : (
                        <span className="flex h-full items-center justify-center text-xs text-charcoal/60">
                          {t("product.noImage", "No image")}
                        </span>
                      )}
                    </div>

                    <div className="flex-1">
                      <Link
                        href={`/shop/${product.id}`}
                        className="text-base font-semibold text-charcoal hover:text-burgundy"
                      >
                        {product.name}
                      </Link>
                      <p className="text-xs text-charcoal/70">
                        {product.weaverBusinessName ?? t("weaver.verifiedBadge", "Verified Weaver")}
                      </p>
                      <p className="mt-1 text-sm font-medium text-charcoal">
                        {t("cart.unitPrice", "Unit price")}: {formatINR(product.price)}
                      </p>
                      <p className="text-sm font-semibold text-burgundy">
                        {t("cart.subtotal", "Subtotal")}: {formatINR(lineSubtotal)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`qty-${product.id}`} className="sr-only">
                        {t("cart.quantity", "Quantity")}
                      </label>
                      <select
                        id={`qty-${product.id}`}
                        value={entry.quantity}
                        onChange={(e) => setQuantity(product.id, Number(e.target.value))}
                        className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {Array.from({ length: MAX_CART_LINE_QTY }, (_, i) => i + 1).map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => removeItem(product.id)}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/40 px-3 py-2 text-xs font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {t("cart.remove", "Remove")}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>

            <aside className="h-fit rounded-xl border border-taupe/40 bg-warm-white p-5">
              <h2 className="text-lg font-semibold text-charcoal">
                {t("cart.summaryTitle", "Order summary")}
              </h2>
              <div className="mt-4 flex items-center justify-between border-b border-taupe/30 pb-3 text-sm">
                <span className="text-charcoal/80">{t("cart.total", "Estimated total")}</span>
                <span className="text-lg font-semibold text-charcoal">
                  {formatINR(subtotalPaise)}
                </span>
              </div>
              <p className="mt-2 text-xs text-charcoal/70">
                {t(
                  "cart.serverVerifyNote",
                  "Final total and product availability are recalculated and verified on the server at checkout.",
                )}
              </p>
              <div className="mt-5 space-y-2">
                <PrimaryButton
                  href="/checkout"
                  disabled={availableLines.length === 0 || unavailableEntries.length > 0}
                  className="w-full"
                >
                  {t("cart.proceedCheckout", "Proceed to checkout")}
                </PrimaryButton>
                <SecondaryButton onClick={clearCart} className="w-full">
                  {t("cart.clearCart", "Clear cart")}
                </SecondaryButton>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
