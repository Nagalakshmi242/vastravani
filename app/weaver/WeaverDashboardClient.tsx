"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";

import {
  createProductAction,
  deleteProductAction,
  deleteProductImageAction,
  updateProductAction,
  updateWeaverPersonalProfileAction,
  uploadProductImageAction,
  upsertWeaverProfileAction,
} from "@/app/weaver/actions";
import { weaverUpdateFulfilmentAction } from "@/app/orders/actions";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LogoutButton } from "@/components/LogoutButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import type { PublicProductImage } from "@/lib/catalogue/queries";
import { PRODUCT_STATUSES } from "@/lib/catalogue/validation";
import { formatINR, paiseToRupeesInput } from "@/lib/format";
import { useLanguage, useTranslation } from "@/lib/i18n";
import { LANGUAGES, type LanguageCode } from "@/lib/i18n/languages";
import type { WeaverOrderFulfilmentRow } from "@/lib/orders/queries";
import { getAllowedWeaverNextStatuses } from "@/lib/orders/validation";
import type { Category, Product, Profile, WeaverProfile } from "@/lib/supabase/types";

export type WeaverOwnedProduct = Product & {
  images: PublicProductImage[];
};

type WeaverDashboardClientProps = {
  displayName: string;
  profile: Profile | null;
  weaverProfile: WeaverProfile | null;
  categories: Category[];
  products: WeaverOwnedProduct[];
  orderFulfilments: WeaverOrderFulfilmentRow[];
  ordersMigrationMissing: boolean;
  loadError: string | null;
};

type ProductFormState = {
  name: string;
  description: string;
  category_id: string;
  price_rupees: string;
  material: string;
  available_colours: string;
  customisable: boolean;
  availability_status: string;
};

const EMPTY_PRODUCT_FORM: ProductFormState = {
  name: "",
  description: "",
  category_id: "",
  price_rupees: "",
  material: "",
  available_colours: "",
  customisable: false,
  availability_status: "draft",
};

export function WeaverDashboardClient({
  displayName,
  profile,
  weaverProfile,
  categories,
  products,
  orderFulfilments,
  ordersMigrationMissing,
  loadError,
}: WeaverDashboardClientProps) {
  const { t } = useTranslation();
  const { setLocale } = useLanguage();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [orderFeedback, setOrderFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const verificationStatus = weaverProfile?.verification_status ?? "pending";
  const isVerified = verificationStatus === "verified";

  // Personal profile form
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [preferredLanguage, setPreferredLanguage] = useState<LanguageCode>(
    profile?.preferred_language ?? "en",
  );
  const [personalFeedback, setPersonalFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Weaver profile form
  const [businessName, setBusinessName] = useState(weaverProfile?.business_name ?? "");
  const [location, setLocation] = useState(weaverProfile?.location ?? "");
  const [experienceYears, setExperienceYears] = useState(
    weaverProfile?.experience_years !== null && weaverProfile?.experience_years !== undefined
      ? String(weaverProfile.experience_years)
      : "",
  );
  const [bio, setBio] = useState(weaverProfile?.description ?? "");
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Product form
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState<ProductFormState>(EMPTY_PRODUCT_FORM);
  const [productFeedback, setProductFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Image upload feedback per product
  const [imageFeedback, setImageFeedback] = useState<Record<string, string>>({});

  function onPersonalProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPersonalFeedback(null);

    startTransition(async () => {
      const res = await updateWeaverPersonalProfileAction({
        full_name: fullName,
        phone,
        preferred_language: preferredLanguage,
      });

      if (!res.ok) {
        setPersonalFeedback({ type: "error", text: res.error });
        return;
      }

      setLocale(preferredLanguage);
      setPersonalFeedback({
        type: "success",
        text: t("customer.profileSaved", "Profile updated."),
      });
      router.refresh();
    });
  }

  function onProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileFeedback(null);

    startTransition(async () => {
      const res = await upsertWeaverProfileAction({
        business_name: businessName,
        description: bio,
        location,
        experience_years: experienceYears,
      });

      if (!res.ok) {
        setProfileFeedback({ type: "error", text: res.error });
        return;
      }

      setProfileFeedback({
        type: "success",
        text: t("weaver.profileSaved", "Weaver profile saved."),
      });
      router.refresh();
    });
  }

  function startEditProduct(p: WeaverOwnedProduct) {
    setProductFeedback(null);
    setEditingProductId(p.id);
    setProductForm({
      name: p.name,
      description: p.description ?? "",
      category_id: p.category_id ?? "",
      price_rupees: paiseToRupeesInput(p.price),
      material: p.material ?? "",
      available_colours: (p.available_colours ?? []).join(", "),
      customisable: p.customisable,
      availability_status: isVerified ? p.availability_status : "draft",
    });
  }

  function cancelEditProduct() {
    setEditingProductId(null);
    setProductForm(EMPTY_PRODUCT_FORM);
  }

  function onProductSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProductFeedback(null);

    startTransition(async () => {
      const res = editingProductId
        ? await updateProductAction(editingProductId, productForm)
        : await createProductAction(productForm);

      if (!res.ok) {
        setProductFeedback({ type: "error", text: res.error });
        return;
      }

      setProductFeedback({
        type: "success",
        text: editingProductId
          ? t("weaver.productUpdated", "Product updated.")
          : t("weaver.productCreated", "Product saved."),
      });
      setEditingProductId(null);
      setProductForm(EMPTY_PRODUCT_FORM);
      router.refresh();
    });
  }

  function onDeleteProduct(productId: string) {
    setProductFeedback(null);
    startTransition(async () => {
      const res = await deleteProductAction(productId);
      if (!res.ok) {
        setProductFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingProductId === productId) {
        cancelEditProduct();
      }
      setProductFeedback({
        type: "success",
        text: t("weaver.productDeleted", "Product deleted."),
      });
      router.refresh();
    });
  }

  function onImageUploadSubmit(productId: string, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const formData = new FormData(formElement);
    formData.set("product_id", productId);

    setImageFeedback((prev) => ({ ...prev, [productId]: "" }));

    startTransition(async () => {
      const res = await uploadProductImageAction(formData);
      if (!res.ok) {
        setImageFeedback((prev) => ({ ...prev, [productId]: res.error }));
        return;
      }
      formElement.reset();
      setImageFeedback((prev) => ({
        ...prev,
        [productId]: t("weaver.imageUploaded", "Image uploaded."),
      }));
      router.refresh();
    });
  }

  function onDeleteImage(productId: string, imageId: string) {
    setImageFeedback((prev) => ({ ...prev, [productId]: "" }));
    startTransition(async () => {
      const res = await deleteProductImageAction(imageId);
      if (!res.ok) {
        setImageFeedback((prev) => ({ ...prev, [productId]: res.error }));
        return;
      }
      setImageFeedback((prev) => ({
        ...prev,
        [productId]: t("weaver.imageDeleted", "Image deleted."),
      }));
      router.refresh();
    });
  }

  function onUpdateFulfilment(orderItemId: string, nextStatus: string) {
    setOrderFeedback(null);
    startTransition(async () => {
      const res = await weaverUpdateFulfilmentAction(orderItemId, nextStatus);
      if (!res.ok) {
        setOrderFeedback({ type: "error", text: res.error });
        return;
      }
      setOrderFeedback({
        type: "success",
        text: t("weaver.orderUpdated", "Order fulfilment status updated."),
      });
      router.refresh();
    });
  }

  const categoryNameMap = new Map(categories.map((c) => [c.id, c.name]));

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">
            {t("weaver.dashboardTitle", "Weaver studio")}
          </h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {t("account.signedInAs", "Signed in as")}{" "}
            <span className="font-medium text-charcoal">{displayName}</span>
          </p>
        </div>
        <LogoutButton />
      </div>

      {/* Verification banner */}
      <div
        role="status"
        className={
          "mt-6 rounded-xl border p-4 text-sm " +
          (isVerified
            ? "border-taupe bg-beige/40 text-charcoal"
            : "border-burgundy/40 bg-burgundy/5 text-charcoal")
        }
      >
        <p className="font-semibold">
          {t("weaver.verificationLabel", "Verification status")}:{" "}
          <span className="uppercase">{t(`verification.${verificationStatus}`, verificationStatus)}</span>
        </p>
        {!isVerified ? (
          <p className="mt-1 text-xs text-charcoal/80">
            {t(
              "weaver.unverifiedNotice",
              "Only verified weavers can publish active listings. Until an administrator verifies your profile, products are limited to draft status and are not publicly visible.",
            )}
          </p>
        ) : (
          <p className="mt-1 text-xs text-charcoal/80">
            {t(
              "weaver.verifiedNotice",
              "Your weaver account is verified. Active products are visible in the public shop.",
            )}
          </p>
        )}
      </div>

      {/* Personal profile */}
      <section
        aria-labelledby="weaver-personal-profile-heading"
        className="mt-8 rounded-xl border border-taupe/40 bg-warm-white p-6"
      >
        <h2 id="weaver-personal-profile-heading" className="text-xl font-semibold text-charcoal">
          {t("customer.profileTitle", "Profile details")}
        </h2>
        <form onSubmit={onPersonalProfileSubmit} className="mt-4 grid gap-4 sm:grid-cols-3">
          <div>
            <label htmlFor="weaver-full-name" className="block text-sm font-medium text-charcoal">
              {t("auth.name")}
            </label>
            <input
              id="weaver-full-name"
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
            <label htmlFor="weaver-phone" className="block text-sm font-medium text-charcoal">
              {t("customer.phone", "Phone")}
            </label>
            <input
              id="weaver-phone"
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="weaver-language" className="block text-sm font-medium text-charcoal">
              {t("auth.preferredLanguage", "Preferred language")}
            </label>
            <select
              id="weaver-language"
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

          {personalFeedback ? (
            <p
              role={personalFeedback.type === "error" ? "alert" : "status"}
              className={
                "sm:col-span-3 rounded-lg border p-3 text-sm " +
                (personalFeedback.type === "error"
                  ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
                  : "border-taupe bg-beige/40 text-charcoal")
              }
            >
              {personalFeedback.text}
            </p>
          ) : null}

          <div className="sm:col-span-3">
            <PrimaryButton type="submit" disabled={isPending}>
              {t("common.save", "Save changes")}
            </PrimaryButton>
          </div>
        </form>
      </section>

      {/* Weaver business profile */}
      <section
        aria-labelledby="weaver-profile-heading"
        className="mt-8 rounded-xl border border-taupe/40 bg-warm-white p-6"
      >
        <h2 id="weaver-profile-heading" className="text-xl font-semibold text-charcoal">
          {t("weaver.businessProfileTitle", "Weaver profile")}
        </h2>
        <form onSubmit={onProfileSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="weaver-business-name" className="block text-sm font-medium text-charcoal">
              {t("auth.businessName", "Business / workshop name")}
            </label>
            <input
              id="weaver-business-name"
              type="text"
              required
              minLength={2}
              maxLength={120}
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="weaver-location" className="block text-sm font-medium text-charcoal">
              {t("auth.location", "Location / weaving cluster")}
            </label>
            <input
              id="weaver-location"
              type="text"
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="weaver-experience" className="block text-sm font-medium text-charcoal">
              {t("weaver.experienceYears", "Years of experience")}
            </label>
            <input
              id="weaver-experience"
              type="number"
              min={0}
              max={100}
              step={1}
              value={experienceYears}
              onChange={(e) => setExperienceYears(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="weaver-bio" className="block text-sm font-medium text-charcoal">
              {t("weaver.description", "Craft & workshop description")}
            </label>
            <textarea
              id="weaver-bio"
              rows={3}
              maxLength={1200}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="mt-1 w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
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

      {/* Product create/edit form */}
      <section
        aria-labelledby="weaver-product-form-heading"
        className="mt-8 rounded-xl border border-taupe/40 bg-warm-white p-6"
      >
        <h2 id="weaver-product-form-heading" className="text-xl font-semibold text-charcoal">
          {editingProductId
            ? t("weaver.editProduct", "Edit product")
            : t("weaver.addProduct", "Add handloom product")}
        </h2>

        <form onSubmit={onProductSubmit} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="prod-name" className="block text-sm font-medium text-charcoal">
              {t("weaver.productName", "Product name")}
            </label>
            <input
              id="prod-name"
              type="text"
              required
              minLength={2}
              maxLength={140}
              value={productForm.name}
              onChange={(e) => setProductForm({ ...productForm, name: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="prod-category" className="block text-sm font-medium text-charcoal">
              {t("product.category")}
            </label>
            <select
              id="prod-category"
              value={productForm.category_id}
              onChange={(e) => setProductForm({ ...productForm, category_id: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              <option value="">{t("weaver.noCategory", "Uncategorised")}</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prod-price" className="block text-sm font-medium text-charcoal">
              {t("weaver.priceInr", "Price (INR)")}
            </label>
            <input
              id="prod-price"
              type="text"
              inputMode="decimal"
              required
              placeholder="2499.00"
              value={productForm.price_rupees}
              onChange={(e) => setProductForm({ ...productForm, price_rupees: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="prod-material" className="block text-sm font-medium text-charcoal">
              {t("product.material")}
            </label>
            <input
              id="prod-material"
              type="text"
              maxLength={100}
              value={productForm.material}
              onChange={(e) => setProductForm({ ...productForm, material: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="prod-colours" className="block text-sm font-medium text-charcoal">
              {t("weaver.coloursCsv", "Available colours (comma-separated)")}
            </label>
            <input
              id="prod-colours"
              type="text"
              placeholder="Burgundy, Gold, Ivory"
              value={productForm.available_colours}
              onChange={(e) => setProductForm({ ...productForm, available_colours: e.target.value })}
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div>
            <label htmlFor="prod-status" className="block text-sm font-medium text-charcoal">
              {t("weaver.availabilityStatus", "Listing status")}
            </label>
            <select
              id="prod-status"
              value={productForm.availability_status}
              onChange={(e) =>
                setProductForm({ ...productForm, availability_status: e.target.value })
              }
              className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            >
              {PRODUCT_STATUSES.map((st) => (
                <option key={st} value={st} disabled={!isVerified && st !== "draft"}>
                  {t(`productStatus.${st}`, st)}
                  {!isVerified && st !== "draft" ? ` (${t("weaver.verifiedOnlyHint", "verified only")})` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="prod-description" className="block text-sm font-medium text-charcoal">
              {t("weaver.productDescription", "Product description")}
            </label>
            <textarea
              id="prod-description"
              rows={3}
              maxLength={2000}
              value={productForm.description}
              onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
              className="mt-1 w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
            />
          </div>

          <div className="sm:col-span-2 flex items-center gap-2">
            <input
              id="prod-customisable"
              type="checkbox"
              checked={productForm.customisable}
              onChange={(e) => setProductForm({ ...productForm, customisable: e.target.checked })}
              className="h-5 w-5 rounded border-taupe text-burgundy focus-visible:ring-2 focus-visible:ring-burgundy"
            />
            <label htmlFor="prod-customisable" className="text-sm text-charcoal">
              {t("weaver.customisableToggle", "Available for customisation requests")}
            </label>
          </div>

          {productFeedback ? (
            <p
              role={productFeedback.type === "error" ? "alert" : "status"}
              className={
                "sm:col-span-2 rounded-lg border p-3 text-sm " +
                (productFeedback.type === "error"
                  ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
                  : "border-taupe bg-beige/40 text-charcoal")
              }
            >
              {productFeedback.text}
            </p>
          ) : null}

          <div className="sm:col-span-2 flex flex-wrap gap-3">
            <PrimaryButton type="submit" disabled={isPending}>
              {editingProductId
                ? t("weaver.updateProductSubmit", "Update product")
                : t("weaver.createProductSubmit", "Save product")}
            </PrimaryButton>
            {editingProductId ? (
              <SecondaryButton onClick={cancelEditProduct} disabled={isPending}>
                {t("common.cancel", "Cancel")}
              </SecondaryButton>
            ) : null}
          </div>
        </form>
      </section>

      {/* Weaver products list + image uploads */}
      <section aria-labelledby="weaver-products-list-heading" className="mt-8">
        <h2 id="weaver-products-list-heading" className="text-xl font-semibold text-charcoal">
          {t("weaver.yourProducts", "Your products")}
        </h2>

        {loadError ? (
          <div className="mt-4">
            <ErrorState body={loadError} />
          </div>
        ) : products.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={t("weaver.emptyProductsTitle", "No products yet")}
              body={t("weaver.emptyProductsBody", "Add your first handloom product above.")}
            />
          </div>
        ) : (
          <div className="mt-4 space-y-6">
            {products.map((product) => (
              <article
                key={product.id}
                className="rounded-xl border border-taupe/40 bg-warm-white p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-charcoal">{product.name}</h3>
                      <span className="rounded-md bg-beige px-2 py-0.5 text-xs font-medium uppercase text-charcoal">
                        {t(`productStatus.${product.availability_status}`, product.availability_status)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm font-medium text-charcoal">
                      {formatINR(product.price)}
                      {product.category_id && categoryNameMap.get(product.category_id)
                        ? ` · ${categoryNameMap.get(product.category_id)}`
                        : ""}
                    </p>
                    {product.description ? (
                      <p className="mt-1 text-xs text-charcoal/70">{product.description}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <SecondaryButton onClick={() => startEditProduct(product)} disabled={isPending}>
                      {t("common.edit", "Edit")}
                    </SecondaryButton>
                    <button
                      type="button"
                      onClick={() => onDeleteProduct(product.id)}
                      disabled={isPending}
                      className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                    >
                      {t("common.delete", "Delete")}
                    </button>
                  </div>
                </div>

                {/* Product images */}
                <div className="mt-4 border-t border-taupe/30 pt-4">
                  <h4 className="text-sm font-semibold text-charcoal">
                    {t("weaver.productImages", "Product images")}
                  </h4>
                  {product.images.length > 0 ? (
                    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {product.images.map((img) => (
                        <li
                          key={img.id}
                          className="overflow-hidden rounded-lg border border-taupe/40 bg-beige/20 p-2"
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden rounded bg-beige">
                            {img.signedUrl ? (
                              <Image
                                src={img.signedUrl}
                                alt={img.alt_text || product.name}
                                fill
                                sizes="180px"
                                className="object-cover"
                                unoptimized
                              />
                            ) : (
                              <span className="flex h-full items-center justify-center text-xs text-charcoal/60">
                                {img.storage_path.split("/").pop()}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteImage(product.id, img.id)}
                            disabled={isPending}
                            className="mt-2 min-h-[36px] w-full rounded border border-burgundy/40 px-2 py-1 text-xs font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                          >
                            {t("common.delete", "Delete")}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-xs text-charcoal/60">
                      {t("weaver.noImages", "No images uploaded yet.")}
                    </p>
                  )}

                  <form
                    onSubmit={(e) => onImageUploadSubmit(product.id, e)}
                    className="mt-3 grid gap-2 sm:grid-cols-4 sm:items-end"
                  >
                    <div className="sm:col-span-2">
                      <label
                        htmlFor={`img-file-${product.id}`}
                        className="block text-xs font-medium text-charcoal"
                      >
                        {t("weaver.uploadImageLabel", "Upload image (JPEG/PNG/WebP, max 5 MB)")}
                      </label>
                      <input
                        id={`img-file-${product.id}`}
                        name="file"
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        required
                        className="mt-1 block w-full text-xs text-charcoal file:mr-3 file:min-h-[36px] file:rounded-lg file:border file:border-taupe file:bg-warm-white file:px-3 file:py-1 file:text-xs file:font-medium file:text-charcoal"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`img-alt-${product.id}`}
                        className="block text-xs font-medium text-charcoal"
                      >
                        {t("weaver.imageAlt", "Alt text")}
                      </label>
                      <input
                        id={`img-alt-${product.id}`}
                        name="alt_text"
                        type="text"
                        maxLength={200}
                        placeholder={product.name}
                        className="mt-1 min-h-[38px] w-full rounded-lg border border-taupe bg-warm-white px-2 py-1 text-xs text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      />
                    </div>
                    <SecondaryButton type="submit" disabled={isPending}>
                      {t("weaver.uploadImageSubmit", "Upload")}
                    </SecondaryButton>
                  </form>
                  {imageFeedback[product.id] ? (
                    <p role="status" className="mt-2 text-xs text-charcoal/80">
                      {imageFeedback[product.id]}
                    </p>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Weaver orders to fulfil */}
      <section aria-labelledby="weaver-orders-heading" className="mt-10">
        <h2 id="weaver-orders-heading" className="text-xl font-semibold text-charcoal">
          {t("weaver.ordersHeading", "Orders for your products")}
        </h2>

        {ordersMigrationMissing ? (
          <p className="mt-3 rounded-lg border border-taupe bg-beige/30 p-3 text-xs text-charcoal">
            {t(
              "orders.migrationMissing",
              "The orders database migration (0003_stage8_stage9_orders.sql) has not been applied to VoiceWeaver-staging yet.",
            )}
          </p>
        ) : null}

        {orderFeedback ? (
          <p
            role={orderFeedback.type === "error" ? "alert" : "status"}
            className={
              "mt-3 rounded-lg border p-3 text-sm " +
              (orderFeedback.type === "error"
                ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
                : "border-taupe bg-beige/40 text-charcoal")
            }
          >
            {orderFeedback.text}
          </p>
        ) : null}

        {!ordersMigrationMissing && orderFulfilments.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title={t("weaver.emptyOrdersTitle", "No orders yet")}
              body={t(
                "weaver.emptyOrdersBody",
                "Customer orders containing your products will appear here once placed.",
              )}
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-4">
            {orderFulfilments.map(({ item, order }) => {
              const isPaid = order.payment_status === "paid" && order.order_status !== "cancelled";
              const nextAllowed = isPaid ? getAllowedWeaverNextStatuses(item.fulfilment_status) : [];
              return (
                <li
                  key={item.id}
                  className="rounded-xl border border-taupe/40 bg-warm-white p-4 text-sm"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-semibold text-charcoal">
                        {order.order_number} · {item.product_name}
                      </p>
                      <p className="text-xs text-charcoal/75">
                        {formatINR(item.unit_price_paise)} × {item.quantity} ={" "}
                        <span className="font-semibold">{formatINR(item.line_total_paise)}</span> ·{" "}
                        {t("orders.paymentLabel", "Payment")}:{" "}
                        {t(`paymentStatus.${order.payment_status}`, order.payment_status)} ·{" "}
                        {t("orders.itemStatusLabel", "Fulfilment")}:{" "}
                        {t(`orderStatus.${item.fulfilment_status}`, item.fulfilment_status)}
                      </p>
                    </div>

                    {nextAllowed.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {nextAllowed.map((st) => (
                          <SecondaryButton
                            key={st}
                            onClick={() => onUpdateFulfilment(item.id, st)}
                            disabled={isPending}
                          >
                            {t(`orderStatus.${st}`, st)}
                          </SecondaryButton>
                        ))}
                      </div>
                    ) : null}
                  </div>

                  {isPaid ? (
                    <p className="mt-2 rounded bg-beige/25 p-2 text-xs text-charcoal/80">
                      <span className="font-semibold">{t("orders.shippingTo", "Ship to")}:</span>{" "}
                      {order.shipping_recipient_name ? `${order.shipping_recipient_name}, ` : ""}
                      {order.shipping_address_line}, {order.shipping_city}, {order.shipping_state} —{" "}
                      {order.shipping_postal_code}, {order.shipping_country}
                      {order.notes ? ` · ${t("orders.noteLabel", "Note")}: ${order.notes}` : ""}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-charcoal/65">
                      {t(
                        "weaver.awaitingPaymentNotice",
                        "Fulfilment actions unlock once sandbox payment is verified as paid.",
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <p className="mt-6 text-xs text-charcoal/60">
        {t(
          "weaver.deferredNote",
          "Orders, voice messaging, and payouts are deferred to a future stage.",
        )}
      </p>
    </div>
  );
}

