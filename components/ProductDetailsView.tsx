"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { useCart } from "@/components/CartProvider";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import { SpeakButton } from "@/components/SpeakButton";
import type { PublicProductItem } from "@/lib/catalogue/queries";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import { MAX_CART_LINE_QTY } from "@/lib/orders/cart";

type ProductDetailsViewProps = {
  product: PublicProductItem;
};

export function ProductDetailsView({ product }: ProductDetailsViewProps) {
  const { t } = useTranslation();
  const { addItem } = useCart();
  const visibleImages = product.images.filter((img) => Boolean(img.signedUrl));
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [cartFeedback, setCartFeedback] = useState<string | null>(null);
  const activeImage = visibleImages[selectedIndex] ?? visibleImages[0] ?? null;
  const isAvailable = product.availability_status === "active" && product.weaverVerified;

  const spokenProductSummary = [
    product.name,
    `${t("product.price")}: ${formatINR(product.price)}`,
    product.weaverBusinessName ? `${t("product.weaver")}: ${product.weaverBusinessName}` : "",
    product.categoryName ? `${t("product.category")}: ${product.categoryName}` : "",
    product.material ? `${t("product.material")}: ${product.material}` : "",
    product.available_colours.length > 0
      ? `${t("product.colour")}: ${product.available_colours.join(", ")}`
      : "",
    product.customisable ? t("product.customizableYes") : "",
    product.description ? product.description.slice(0, 220) : "",
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <nav aria-label={t("nav.breadcrumb", "Breadcrumb")} className="text-sm text-charcoal/70">
        <Link
          href="/shop"
          className="hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        >
          {t("common.shop")}
        </Link>
        <span aria-hidden="true"> / </span>
        <span>{product.name}</span>
      </nav>

      <div className="mt-4 grid grid-cols-1 gap-8 lg:grid-cols-2">
        <div>
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-taupe/40 bg-gradient-to-br from-beige via-warm-white to-taupe/60">
            {activeImage?.signedUrl ? (
              <Image
                src={activeImage.signedUrl}
                alt={activeImage.alt_text || product.name}
                fill
                sizes="(max-width: 1024px) 100vw, 50vw"
                className="object-cover"
                unoptimized
              />
            ) : (
              <div className="flex h-full items-center justify-center">
                <span className="rounded-md bg-warm-white/80 px-3 py-1.5 text-xs font-medium text-charcoal/70">
                  {t("product.noImage", "No image")}
                </span>
              </div>
            )}
          </div>

          {visibleImages.length > 1 ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {visibleImages.map((img, index) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedIndex(index)}
                  aria-label={`${t("product.viewImage", "View image")} ${index + 1}`}
                  aria-pressed={index === selectedIndex}
                  className={
                    "relative h-16 w-20 overflow-hidden rounded-lg border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                    (index === selectedIndex ? "border-burgundy" : "border-taupe/40")
                  }
                >
                  {img.signedUrl ? (
                    <Image
                      src={img.signedUrl}
                      alt={img.alt_text || `${product.name} ${index + 1}`}
                      fill
                      sizes="80px"
                      className="object-cover"
                      unoptimized
                    />
                  ) : null}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          {product.weaverVerified ? (
            <span className="inline-flex rounded-md bg-beige px-2 py-1 text-xs font-medium text-burgundy">
              {t("weaver.verified")}
            </span>
          ) : null}
          <h1 className="mt-3 text-3xl font-semibold text-charcoal">{product.name}</h1>
          <p className="mt-2 text-sm text-charcoal/70">
            {t("product.weaver")}:{" "}
            <Link
              href={`/weavers/${product.weaver_id}`}
              className="font-medium text-burgundy hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {product.weaverBusinessName ?? t("weaver.verifiedBadge", "Verified Weaver")}
            </Link>
            {product.weaverLocation ? ` (${product.weaverLocation})` : ""}
          </p>

          <p className="mt-4 text-2xl font-semibold text-charcoal">
            <span className="sr-only">{t("product.price")}: </span>
            {formatINR(product.price)}
          </p>

          {product.description ? (
            <p className="mt-4 whitespace-pre-line text-sm text-charcoal/80">
              {product.description}
            </p>
          ) : null}

          <dl className="mt-4 space-y-1.5 text-sm text-charcoal/80">
            {product.categoryName ? (
              <div className="flex gap-2">
                <dt className="font-medium">{t("product.category")}:</dt>
                <dd>{product.categoryName}</dd>
              </div>
            ) : null}
            {product.material ? (
              <div className="flex gap-2">
                <dt className="font-medium">{t("product.material")}:</dt>
                <dd>{product.material}</dd>
              </div>
            ) : null}
            {product.available_colours.length > 0 ? (
              <div className="flex gap-2">
                <dt className="font-medium">{t("product.colour")}:</dt>
                <dd>{product.available_colours.join(", ")}</dd>
              </div>
            ) : null}
            <div className="flex gap-2">
              <dt className="font-medium">{t("weaver.availabilityStatus", "Listing status")}:</dt>
              <dd>{t(`productStatus.${product.availability_status}`, product.availability_status)}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="font-medium">{t("product.customizable")}:</dt>
              <dd>
                {product.customisable
                  ? t("product.customizableYes")
                  : t("product.customizableNo")}
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <SpeakButton
              text={spokenProductSummary}
              label={t("voice.tts.listenProduct", "Listen to product details")}
            />
          </div>

          <p className="mt-4 text-xs text-charcoal/60">
            {t(
              "product.checkoutDeferred",
              "Cart, custom orders, voice messaging, and checkout will be added in a future stage.",
            )}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <label htmlFor="detail-qty" className="text-sm font-medium text-charcoal">
              {t("cart.quantity", "Quantity")}
            </label>
            <select
              id="detail-qty"
              value={quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
              className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {Array.from({ length: MAX_CART_LINE_QTY }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>

            <PrimaryButton
              disabled={!isAvailable}
              onClick={() => {
                const res = addItem(product.id, quantity);
                setCartFeedback(res.ok ? t("cart.addedNotice", "Added to cart.") : res.error);
              }}
            >
              {t("cart.addToCart", "Add to cart")}
            </PrimaryButton>
            <SecondaryButton href="/cart">{t("cart.viewCart", "View cart")}</SecondaryButton>
            <SecondaryButton href={`/weavers/${product.weaver_id}`}>
              {t("product.weaver")}
            </SecondaryButton>
          </div>
          {cartFeedback ? (
            <p role="status" className="mt-2 text-xs font-medium text-burgundy">
              {cartFeedback}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

