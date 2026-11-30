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

type ProductCardProps = {
  product: PublicProductItem;
};

export function ProductCard({ product }: ProductCardProps) {
  const { t } = useTranslation();
  const { addItem } = useCart();
  const [addedFeedback, setAddedFeedback] = useState<string | null>(null);
  const primaryImage = product.images.find((img) => Boolean(img.signedUrl)) ?? null;
  const isAvailable = product.availability_status === "active" && product.weaverVerified;
  const spokenSummary = [
    product.name,
    formatINR(product.price),
    product.weaverBusinessName ?? "",
    product.material ? `${t("product.material")}: ${product.material}` : "",
  ]
    .filter(Boolean)
    .join(". ");

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border border-taupe/40 bg-warm-white shadow-sm transition-shadow hover:shadow-md">
      <Link
        href={`/shop/${product.id}`}
        className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
        aria-label={product.name}
      >
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-beige">
          {primaryImage?.signedUrl ? (
            <Image
              src={primaryImage.signedUrl}
              alt={primaryImage.alt_text || product.name}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
              className="object-cover"
              unoptimized
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-beige via-warm-white to-taupe/60">
              <span className="rounded-md bg-warm-white/80 px-2 py-1 text-xs font-medium text-charcoal/70">
                {t("product.noImage", "No image")}
              </span>
            </div>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold text-charcoal">
            <Link
              href={`/shop/${product.id}`}
              className="hover:text-burgundy focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {product.name}
            </Link>
          </h3>
        </div>

        <p className="text-sm text-charcoal/70">
          {product.weaverBusinessName ?? t("weaver.verifiedBadge", "Verified Weaver")}
        </p>

        <dl className="mt-1 space-y-1 text-sm text-charcoal/80">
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
        </dl>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <p className="text-base font-semibold text-charcoal">
            <span className="sr-only">{t("product.price")}: </span>
            {formatINR(product.price)}
          </p>
          {product.customisable ? (
            <span className="text-xs font-medium text-burgundy">{t("product.customizable")}</span>
          ) : null}
        </div>

        <div className="mt-2 flex flex-col gap-2">
          <SpeakButton
            text={spokenSummary}
            label={t("voice.tts.listenSummary", "Listen")}
            compact
          />
          <PrimaryButton
            onClick={() => {
              const res = addItem(product.id, 1);
              setAddedFeedback(
                res.ok ? t("cart.addedNotice", "Added to cart.") : res.error,
              );
            }}
            disabled={!isAvailable}
            className="w-full"
          >
            {t("cart.addToCart", "Add to cart")}
          </PrimaryButton>
          {addedFeedback ? (
            <p role="status" className="text-center text-xs font-medium text-burgundy">
              {addedFeedback}{" "}
              <Link href="/cart" className="underline">
                {t("cart.viewCart", "View cart")}
              </Link>
            </p>
          ) : null}
          <SecondaryButton href={`/shop/${product.id}`} className="w-full">
            {t("common.learnMore")}
          </SecondaryButton>
        </div>
      </div>
    </article>
  );
}
