"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition, type FormEvent } from "react";

import {
  adminDeleteProductAction,
  createCategoryAction,
  deleteCategoryAction,
  moderateProductStatusAction,
  setUserRoleAction,
  setWeaverVerificationAction,
  updateCategoryAction,
} from "@/app/admin/actions";
import { adminUpdateOrderAction } from "@/app/orders/actions";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { LogoutButton } from "@/components/LogoutButton";
import { PrimaryButton } from "@/components/PrimaryButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import {
  PRODUCT_STATUSES,
  VERIFICATION_STATUSES,
  slugifyCategory,
} from "@/lib/catalogue/validation";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { OrderWithDetails } from "@/lib/orders/queries";
import { ORDER_STATUSES, PAYMENT_STATUSES } from "@/lib/orders/validation";
import {
  USER_ROLES,
  type Category,
  type Product,
  type Profile,
  type WeaverProfile,
} from "@/lib/supabase/types";

type AdminTab = "categories" | "weavers" | "users" | "products" | "orders";
type WeaverFilter = "all" | WeaverProfile["verification_status"];
type ProductFilter = "all" | (typeof PRODUCT_STATUSES)[number];

type AdminDashboardClientProps = {
  currentAdminId: string;
  displayName: string;
  categories: Category[];
  weavers: WeaverProfile[];
  profiles: Profile[];
  products: Product[];
  orders: OrderWithDetails[];
  ordersMigrationMissing: boolean;
  loadError: string | null;
};

type CategoryFormState = {
  name: string;
  slug: string;
  description: string;
  is_active: boolean;
};

const EMPTY_CATEGORY: CategoryFormState = {
  name: "",
  slug: "",
  description: "",
  is_active: true,
};

function verificationBadgeClass(status: string): string {
  if (status === "verified") return "bg-beige text-charcoal border-taupe";
  if (status === "pending") return "bg-burgundy/10 text-burgundy border-burgundy/30";
  return "bg-warm-white text-charcoal/70 border-taupe/60";
}

function productBadgeClass(status: string): string {
  if (status === "active") return "bg-beige text-charcoal border-taupe";
  if (status === "draft") return "bg-warm-white text-charcoal/80 border-taupe/60";
  return "bg-burgundy/10 text-burgundy border-burgundy/30";
}

export function AdminDashboardClient({
  currentAdminId,
  displayName,
  categories,
  weavers,
  profiles,
  products,
  orders,
  ordersMigrationMissing,
  loadError,
}: AdminDashboardClientProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [tab, setTab] = useState<AdminTab>("weavers");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  // Filters & inline delete confirmations
  const [weaverFilter, setWeaverFilter] = useState<WeaverFilter>("all");
  const [productFilter, setProductFilter] = useState<ProductFilter>("all");
  const [confirmDeleteCatId, setConfirmDeleteCatId] = useState<string | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);

  // Category form state
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catForm, setCatForm] = useState<CategoryFormState>(EMPTY_CATEGORY);

  // Local pending selections for roles, verification, product statuses, and orders
  const [roleSelections, setRoleSelections] = useState<Record<string, string>>({});
  const [verificationSelections, setVerificationSelections] = useState<Record<string, string>>({});
  const [productStatusSelections, setProductStatusSelections] = useState<Record<string, string>>({});
  const [orderStatusSelections, setOrderStatusSelections] = useState<Record<string, string>>({});
  const [orderPaymentSelections, setOrderPaymentSelections] = useState<Record<string, string>>({});

  const profileMap = useMemo(() => new Map(profiles.map((p) => [p.id, p])), [profiles]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const weaverMap = useMemo(() => new Map(weavers.map((w) => [w.user_id, w])), [weavers]);

  const metrics = useMemo(() => {
    const customerCount = profiles.filter((p) => p.role === "customer").length;
    const weaverRoleCount = profiles.filter((p) => p.role === "weaver").length;
    const adminCount = profiles.filter((p) => p.role === "admin").length;

    const pendingWeavers = weavers.filter((w) => w.verification_status === "pending").length;
    const verifiedWeavers = weavers.filter((w) => w.verification_status === "verified").length;
    const rejectedWeavers = weavers.filter((w) => w.verification_status === "rejected").length;
    const suspendedWeavers = weavers.filter((w) => w.verification_status === "suspended").length;

    const activeProducts = products.filter((p) => p.availability_status === "active").length;
    const draftProducts = products.filter((p) => p.availability_status === "draft").length;
    const otherProducts = products.length - activeProducts - draftProducts;

    const activeCategories = categories.filter((c) => c.is_active).length;
    const hiddenCategories = categories.length - activeCategories;

    return {
      customerCount,
      weaverRoleCount,
      adminCount,
      pendingWeavers,
      verifiedWeavers,
      rejectedWeavers,
      suspendedWeavers,
      activeProducts,
      draftProducts,
      otherProducts,
      activeCategories,
      hiddenCategories,
    };
  }, [profiles, weavers, products, categories]);

  const filteredWeavers = useMemo(() => {
    if (weaverFilter === "all") return weavers;
    return weavers.filter((w) => w.verification_status === weaverFilter);
  }, [weavers, weaverFilter]);

  const filteredProducts = useMemo(() => {
    if (productFilter === "all") return products;
    return products.filter((p) => p.availability_status === productFilter);
  }, [products, productFilter]);

  function translateRole(role: string): string {
    return t(`role.${role}`, role);
  }

  function translateVerificationStatus(status: string): string {
    return t(`verification.${status}`, status);
  }

  function translateProductStatus(status: string): string {
    return t(`productStatus.${status}`, status);
  }

  function startEditCategory(cat: Category) {
    setFeedback(null);
    setConfirmDeleteCatId(null);
    setEditingCatId(cat.id);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? "",
      is_active: cat.is_active,
    });
  }

  function cancelEditCategory() {
    setEditingCatId(null);
    setCatForm(EMPTY_CATEGORY);
  }

  function onCategorySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    startTransition(async () => {
      const res = editingCatId
        ? await updateCategoryAction(editingCatId, catForm)
        : await createCategoryAction(catForm);

      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }

      setFeedback({
        type: "success",
        text: editingCatId
          ? t("admin.categoryUpdated", "Category updated.")
          : t("admin.categoryCreated", "Category created."),
      });
      setEditingCatId(null);
      setCatForm(EMPTY_CATEGORY);
      router.refresh();
    });
  }

  function onToggleCategoryActive(cat: Category) {
    setFeedback(null);
    startTransition(async () => {
      const res = await updateCategoryAction(cat.id, {
        name: cat.name,
        slug: cat.slug,
        description: cat.description ?? "",
        is_active: !cat.is_active,
      });
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({
        type: "success",
        text: !cat.is_active
          ? t("admin.categoryActivated", "Category activated.")
          : t("admin.categoryDeactivated", "Category hidden from public shop."),
      });
      router.refresh();
    });
  }

  function onDeleteCategory(categoryId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await deleteCategoryAction(categoryId);
      setConfirmDeleteCatId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      if (editingCatId === categoryId) cancelEditCategory();
      setFeedback({ type: "success", text: t("admin.categoryDeleted", "Category deleted.") });
      router.refresh();
    });
  }

  function onVerificationSave(userId: string, nextStatus: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await setWeaverVerificationAction(userId, nextStatus);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setVerificationSelections((prev) => ({ ...prev, [userId]: nextStatus }));
      setFeedback({
        type: "success",
        text: t("admin.verificationUpdated", "Weaver verification status updated."),
      });
      router.refresh();
    });
  }

  function onRoleSave(userId: string, fallbackRole: string) {
    setFeedback(null);
    const nextRole = roleSelections[userId] ?? fallbackRole;
    startTransition(async () => {
      const res = await setUserRoleAction(userId, nextRole);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: t("admin.roleUpdated", "User role updated.") });
      router.refresh();
    });
  }

  function onProductModerate(productId: string, nextStatus: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await moderateProductStatusAction(productId, nextStatus);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setProductStatusSelections((prev) => ({ ...prev, [productId]: nextStatus }));
      setFeedback({
        type: "success",
        text: t("admin.productModerated", "Product status updated."),
      });
      router.refresh();
    });
  }

  function onProductDelete(productId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await adminDeleteProductAction(productId);
      setConfirmDeleteProdId(null);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: t("admin.productDeleted", "Product deleted.") });
      router.refresh();
    });
  }

  function onOrderSave(orderId: string, fallbackOrderStatus: string, fallbackPaymentStatus: string) {
    setFeedback(null);
    const nextOrderStatus = orderStatusSelections[orderId] ?? fallbackOrderStatus;
    const nextPaymentStatus = orderPaymentSelections[orderId] ?? fallbackPaymentStatus;
    startTransition(async () => {
      const res = await adminUpdateOrderAction(orderId, nextOrderStatus, nextPaymentStatus);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: t("admin.orderUpdated", "Order updated.") });
      router.refresh();
    });
  }

  const tabs: Array<{ id: AdminTab; label: string; count: number }> = [
    { id: "weavers", label: t("admin.tabs.weavers", "Weavers"), count: weavers.length },
    { id: "products", label: t("admin.tabs.products", "Products"), count: products.length },
    { id: "orders", label: t("admin.tabs.orders", "Orders"), count: orders.length },
    { id: "categories", label: t("admin.tabs.categories", "Categories"), count: categories.length },
    { id: "users", label: t("admin.tabs.users", "Users & Roles"), count: profiles.length },
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">
            {t("admin.title", "Admin console")}
          </h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {t("account.signedInAs", "Signed in as")}{" "}
            <span className="font-medium text-charcoal">{displayName}</span> (
            {translateRole("admin")})
          </p>
        </div>
        <div className="flex items-center gap-3">
          {isPending ? (
            <span role="status" aria-live="polite" className="text-xs font-medium text-burgundy">
              {t("admin.saving", "Updating…")}
            </span>
          ) : null}
          <LogoutButton />
        </div>
      </div>

      {loadError ? (
        <div className="mt-6">
          <ErrorState body={loadError} />
        </div>
      ) : null}

      {/* Dashboard overview cards */}
      <section aria-labelledby="admin-overview-heading" className="mt-6">
        <h2 id="admin-overview-heading" className="sr-only">
          {t("admin.overviewHeading", "Platform overview")}
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            type="button"
            onClick={() => {
              setTab("weavers");
              setWeaverFilter("pending");
              setFeedback(null);
            }}
            className="rounded-xl border border-burgundy/40 bg-burgundy/5 p-4 text-left transition-colors hover:bg-burgundy/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-burgundy">
              {t("admin.overview.pendingVerifications", "Pending verifications")}
            </p>
            <p className="mt-1 text-3xl font-semibold text-charcoal">{metrics.pendingWeavers}</p>
            <p className="mt-1 text-xs text-charcoal/70">
              {t("admin.overview.weaversTotal", "Total weavers")}: {weavers.length} ·{" "}
              {translateVerificationStatus("verified")}: {metrics.verifiedWeavers}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("users");
              setFeedback(null);
            }}
            className="rounded-xl border border-taupe/40 bg-warm-white p-4 text-left transition-colors hover:bg-beige/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">
              {t("admin.overview.users", "Registered users")}
            </p>
            <p className="mt-1 text-3xl font-semibold text-charcoal">{profiles.length}</p>
            <p className="mt-1 text-xs text-charcoal/70">
              {translateRole("customer")}: {metrics.customerCount} · {translateRole("weaver")}:{" "}
              {metrics.weaverRoleCount} · {translateRole("admin")}: {metrics.adminCount}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("products");
              setProductFilter("all");
              setFeedback(null);
            }}
            className="rounded-xl border border-taupe/40 bg-warm-white p-4 text-left transition-colors hover:bg-beige/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">
              {t("admin.overview.products", "Submitted products")}
            </p>
            <p className="mt-1 text-3xl font-semibold text-charcoal">{products.length}</p>
            <p className="mt-1 text-xs text-charcoal/70">
              {translateProductStatus("active")}: {metrics.activeProducts} ·{" "}
              {translateProductStatus("draft")}: {metrics.draftProducts}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab("categories");
              setFeedback(null);
            }}
            className="rounded-xl border border-taupe/40 bg-warm-white p-4 text-left transition-colors hover:bg-beige/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
          >
            <p className="text-xs font-medium uppercase tracking-wide text-charcoal/70">
              {t("admin.overview.categories", "Categories")}
            </p>
            <p className="mt-1 text-3xl font-semibold text-charcoal">{categories.length}</p>
            <p className="mt-1 text-xs text-charcoal/70">
              {t("admin.activeLabel", "Active")}: {metrics.activeCategories} ·{" "}
              {t("admin.hiddenLabel", "Hidden")}: {metrics.hiddenCategories}
            </p>
          </button>
        </div>
      </section>

      {/* Section tabs */}
      <div
        role="tablist"
        aria-label={t("admin.sectionsLabel", "Admin management sections")}
        className="mt-6 flex flex-wrap gap-2 border-b border-taupe/40 pb-3"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => {
              setTab(item.id);
              setFeedback(null);
            }}
            className={
              "min-h-[44px] rounded-lg px-4 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
              (tab === item.id
                ? "bg-burgundy text-warm-white"
                : "border border-taupe bg-warm-white text-charcoal hover:bg-beige")
            }
          >
            {item.label} ({item.count})
          </button>
        ))}
      </div>

      {feedback ? (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            "mt-4 rounded-lg border p-3 text-sm " +
            (feedback.type === "error"
              ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
              : "border-taupe bg-beige/40 text-charcoal")
          }
        >
          {feedback.text}
        </p>
      ) : null}

      {/* Weaver Verification Tab */}
      {tab === "weavers" ? (
        <section aria-label={t("admin.tabs.weavers", "Weavers")} className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", ...VERIFICATION_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setWeaverFilter(status)}
                aria-pressed={weaverFilter === status}
                className={
                  "min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                  (weaverFilter === status
                    ? "border-burgundy bg-burgundy text-warm-white"
                    : "border-taupe bg-warm-white text-charcoal hover:bg-beige")
                }
              >
                {status === "all" ? t("common.all", "All") : translateVerificationStatus(status)}
              </button>
            ))}
          </div>

          {filteredWeavers.length === 0 ? (
            <EmptyState
              title={t("admin.emptyWeavers", "No weaver profiles yet")}
              body={t("admin.emptyWeaversBody", "Registered weavers will appear here for review.")}
            />
          ) : (
            <ul className="space-y-3">
              {filteredWeavers.map((w) => {
                const owner = profileMap.get(w.user_id);
                const selectedStatus = verificationSelections[w.user_id] ?? w.verification_status;
                return (
                  <li
                    key={w.id}
                    className="flex flex-col gap-4 rounded-xl border border-taupe/40 bg-warm-white p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-charcoal">
                          {w.business_name ?? owner?.full_name ?? w.user_id}
                        </p>
                        <span
                          className={
                            "rounded border px-2 py-0.5 text-xs font-medium " +
                            verificationBadgeClass(w.verification_status)
                          }
                        >
                          {translateVerificationStatus(w.verification_status)}
                        </span>
                      </div>
                      <p className="text-xs text-charcoal/70">
                        {owner?.full_name ? `${owner.full_name} · ` : ""}
                        {t("customer.roleLabel", "Role")}:{" "}
                        {owner?.role ? translateRole(owner.role) : t("admin.unknown", "unknown")}
                        {w.location ? ` · ${w.location}` : ""}
                        {w.experience_years !== null
                          ? ` · ${w.experience_years} ${t("weaver.yearsUnit", "years")}`
                          : ""}
                      </p>
                      {w.description ? (
                        <p className="text-xs text-charcoal/80">{w.description}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {w.verification_status !== "verified" ? (
                        <PrimaryButton
                          onClick={() => onVerificationSave(w.user_id, "verified")}
                          disabled={isPending}
                        >
                          {t("admin.approve", "Approve")}
                        </PrimaryButton>
                      ) : null}
                      {w.verification_status !== "rejected" ? (
                        <button
                          type="button"
                          onClick={() => onVerificationSave(w.user_id, "rejected")}
                          disabled={isPending}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                        >
                          {t("admin.reject", "Reject")}
                        </button>
                      ) : null}

                      <label htmlFor={`verif-${w.user_id}`} className="sr-only">
                        {t("weaver.verificationLabel", "Verification status")}
                      </label>
                      <select
                        id={`verif-${w.user_id}`}
                        value={selectedStatus}
                        onChange={(e) =>
                          setVerificationSelections((prev) => ({
                            ...prev,
                            [w.user_id]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {VERIFICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {translateVerificationStatus(st)}
                          </option>
                        ))}
                      </select>
                      <SecondaryButton
                        onClick={() => onVerificationSave(w.user_id, selectedStatus)}
                        disabled={isPending}
                      >
                        {t("common.save", "Save changes")}
                      </SecondaryButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Product Moderation Tab */}
      {tab === "products" ? (
        <section aria-label={t("admin.tabs.products", "Products")} className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(["all", ...PRODUCT_STATUSES] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setProductFilter(status)}
                aria-pressed={productFilter === status}
                className={
                  "min-h-[38px] rounded-lg border px-3 py-1.5 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy " +
                  (productFilter === status
                    ? "border-burgundy bg-burgundy text-warm-white"
                    : "border-taupe bg-warm-white text-charcoal hover:bg-beige")
                }
              >
                {status === "all" ? t("common.all", "All") : translateProductStatus(status)}
              </button>
            ))}
          </div>

          {filteredProducts.length === 0 ? (
            <EmptyState title={t("admin.emptyProducts", "No products in database")} />
          ) : (
            <ul className="space-y-3">
              {filteredProducts.map((prod) => {
                const selectedStatus = productStatusSelections[prod.id] ?? prod.availability_status;
                const weaver = weaverMap.get(prod.weaver_id);
                const weaverName = weaver?.business_name ?? prod.weaver_id;
                const weaverIsVerified = weaver?.verification_status === "verified";
                const categoryName = prod.category_id ? categoryMap.get(prod.category_id) : null;
                return (
                  <li
                    key={prod.id}
                    className="flex flex-col gap-4 rounded-xl border border-taupe/40 bg-warm-white p-4 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-semibold text-charcoal">{prod.name}</p>
                        <span
                          className={
                            "rounded border px-2 py-0.5 text-xs font-medium " +
                            productBadgeClass(prod.availability_status)
                          }
                        >
                          {translateProductStatus(prod.availability_status)}
                        </span>
                        {!weaverIsVerified ? (
                          <span className="rounded bg-burgundy/10 px-2 py-0.5 text-xs font-medium text-burgundy">
                            {t("admin.unverifiedWeaverTag", "Weaver unverified")}
                          </span>
                        ) : null}
                      </div>
                      <p className="text-xs text-charcoal/70">
                        {formatINR(prod.price)} · {weaverName}
                        {categoryName ? ` · ${categoryName}` : ""}
                        {prod.material ? ` · ${prod.material}` : ""}
                      </p>
                      {prod.available_colours.length > 0 ? (
                        <p className="text-xs text-charcoal/70">
                          {t("product.colour")}: {prod.available_colours.join(", ")}
                          {prod.customisable ? ` · ${t("product.customizable")}` : ""}
                        </p>
                      ) : null}
                      {prod.description ? (
                        <p className="text-xs text-charcoal/80">{prod.description}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {prod.availability_status !== "active" ? (
                        <PrimaryButton
                          onClick={() => onProductModerate(prod.id, "active")}
                          disabled={isPending || !weaverIsVerified}
                          title={
                            !weaverIsVerified
                              ? t(
                                  "admin.requiresVerifiedWeaver",
                                  "Weaver must be verified before publishing active products.",
                                )
                              : undefined
                          }
                        >
                          {t("admin.approvePublish", "Approve / Publish")}
                        </PrimaryButton>
                      ) : (
                        <SecondaryButton
                          onClick={() => onProductModerate(prod.id, "draft")}
                          disabled={isPending}
                        >
                          {t("admin.moveToDraft", "Move to draft")}
                        </SecondaryButton>
                      )}

                      <label htmlFor={`prod-mod-${prod.id}`} className="sr-only">
                        {t("weaver.availabilityStatus", "Listing status")}
                      </label>
                      <select
                        id={`prod-mod-${prod.id}`}
                        value={selectedStatus}
                        onChange={(e) =>
                          setProductStatusSelections((prev) => ({
                            ...prev,
                            [prod.id]: e.target.value,
                          }))
                        }
                        className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {PRODUCT_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {translateProductStatus(st)}
                          </option>
                        ))}
                      </select>
                      <SecondaryButton
                        onClick={() => onProductModerate(prod.id, selectedStatus)}
                        disabled={isPending}
                      >
                        {t("common.save", "Save changes")}
                      </SecondaryButton>

                      {confirmDeleteProdId === prod.id ? (
                        <>
                          <button
                            type="button"
                            onClick={() => onProductDelete(prod.id)}
                            disabled={isPending}
                            className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-burgundy px-4 py-2 text-sm font-semibold text-warm-white hover:bg-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                          >
                            {t("admin.confirmDelete", "Confirm delete")}
                          </button>
                          <SecondaryButton
                            onClick={() => setConfirmDeleteProdId(null)}
                            disabled={isPending}
                          >
                            {t("common.cancel", "Cancel")}
                          </SecondaryButton>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteProdId(prod.id)}
                          disabled={isPending}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                        >
                          {t("common.delete", "Delete")}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Categories Tab */}
      {tab === "categories" ? (
        <section aria-label={t("admin.tabs.categories", "Categories")} className="mt-6 space-y-6">
          <form
            onSubmit={onCategorySubmit}
            className="grid gap-4 rounded-xl border border-taupe/40 bg-warm-white p-6 sm:grid-cols-2"
          >
            <h2 className="sm:col-span-2 text-lg font-semibold text-charcoal">
              {editingCatId
                ? t("admin.editCategory", "Edit category")
                : t("admin.addCategory", "Add category")}
            </h2>

            <div>
              <label htmlFor="cat-name" className="block text-sm font-medium text-charcoal">
                {t("admin.categoryName", "Name")}
              </label>
              <input
                id="cat-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={catForm.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setCatForm((prev) => ({
                    ...prev,
                    name,
                    slug: editingCatId ? prev.slug : slugifyCategory(name),
                  }));
                }}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
            </div>

            <div>
              <label htmlFor="cat-slug" className="block text-sm font-medium text-charcoal">
                {t("admin.categorySlug", "Slug")}
              </label>
              <input
                id="cat-slug"
                type="text"
                required
                maxLength={80}
                value={catForm.slug}
                onChange={(e) => setCatForm({ ...catForm, slug: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cat-desc" className="block text-sm font-medium text-charcoal">
                {t("admin.categoryDescription", "Description")}
              </label>
              <input
                id="cat-desc"
                type="text"
                maxLength={500}
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                className="mt-1 min-h-[44px] w-full rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
              />
            </div>

            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                id="cat-active"
                type="checkbox"
                checked={catForm.is_active}
                onChange={(e) => setCatForm({ ...catForm, is_active: e.target.checked })}
                className="h-5 w-5 rounded border-taupe text-burgundy focus-visible:ring-2 focus-visible:ring-burgundy"
              />
              <label htmlFor="cat-active" className="text-sm text-charcoal">
                {t("admin.categoryActive", "Active in public shop")}
              </label>
            </div>

            <div className="sm:col-span-2 flex flex-wrap gap-3">
              <PrimaryButton type="submit" disabled={isPending}>
                {editingCatId
                  ? t("common.save", "Save changes")
                  : t("admin.createCategorySubmit", "Create category")}
              </PrimaryButton>
              {editingCatId ? (
                <SecondaryButton onClick={cancelEditCategory} disabled={isPending}>
                  {t("common.cancel", "Cancel")}
                </SecondaryButton>
              ) : null}
            </div>
          </form>

          {categories.length === 0 ? (
            <EmptyState
              title={t("admin.emptyCategories", "No categories yet")}
              body={t("admin.emptyCategoriesBody", "Create dynamic categories above.")}
            />
          ) : (
            <ul className="space-y-3">
              {categories.map((cat) => (
                <li
                  key={cat.id}
                  className="flex flex-col gap-3 rounded-xl border border-taupe/40 bg-warm-white p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-charcoal">{cat.name}</span>
                      <span className="text-xs text-charcoal/60">/{cat.slug}</span>
                      <span className="rounded bg-beige px-2 py-0.5 text-xs font-medium text-charcoal">
                        {cat.is_active
                          ? t("admin.activeLabel", "Active")
                          : t("admin.hiddenLabel", "Hidden")}
                      </span>
                    </div>
                    {cat.description ? (
                      <p className="mt-1 text-xs text-charcoal/70">{cat.description}</p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <SecondaryButton
                      onClick={() => onToggleCategoryActive(cat)}
                      disabled={isPending}
                    >
                      {cat.is_active
                        ? t("admin.deactivateCategory", "Deactivate")
                        : t("admin.activateCategory", "Activate")}
                    </SecondaryButton>
                    <SecondaryButton onClick={() => startEditCategory(cat)} disabled={isPending}>
                      {t("common.edit", "Edit")}
                    </SecondaryButton>
                    {confirmDeleteCatId === cat.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => onDeleteCategory(cat.id)}
                          disabled={isPending}
                          className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-burgundy px-4 py-2 text-sm font-semibold text-warm-white hover:bg-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                        >
                          {t("admin.confirmDelete", "Confirm delete")}
                        </button>
                        <SecondaryButton
                          onClick={() => setConfirmDeleteCatId(null)}
                          disabled={isPending}
                        >
                          {t("common.cancel", "Cancel")}
                        </SecondaryButton>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteCatId(cat.id)}
                        disabled={isPending}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                      >
                        {t("common.delete", "Delete")}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {/* Orders & Payments Tab */}
      {tab === "orders" ? (
        <section aria-label={t("admin.tabs.orders", "Orders")} className="mt-6 space-y-4">
          {ordersMigrationMissing ? (
            <p className="rounded-lg border border-taupe bg-beige/30 p-3 text-xs text-charcoal">
              {t(
                "orders.migrationMissing",
                "The orders database migration (0003_stage8_stage9_orders.sql) has not been applied to VoiceWeaver-staging yet.",
              )}
            </p>
          ) : orders.length === 0 ? (
            <EmptyState title={t("orders.emptyTitle", "No orders yet")} />
          ) : (
            <ul className="space-y-4">
              {orders.map((ord) => {
                const selectedOrdStatus = orderStatusSelections[ord.id] ?? ord.order_status;
                const selectedPayStatus = orderPaymentSelections[ord.id] ?? ord.payment_status;
                const customer = profileMap.get(ord.customer_id);
                return (
                  <li
                    key={ord.id}
                    className="rounded-xl border border-taupe/40 bg-warm-white p-4 text-sm"
                  >
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                      <div>
                        <p className="font-semibold text-charcoal">
                          {ord.order_number} · {formatINR(ord.total_paise)}
                        </p>
                        <p className="text-xs text-charcoal/70">
                          {customer?.full_name ?? ord.customer_id} ·{" "}
                          {ord.shipping_city}, {ord.shipping_state} ·{" "}
                          {ord.items.length} {t("admin.orderItemsCount", "items")}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <label htmlFor={`ord-st-${ord.id}`} className="sr-only">
                          {t("admin.orderStatusLabel", "Order status")}
                        </label>
                        <select
                          id={`ord-st-${ord.id}`}
                          value={selectedOrdStatus}
                          onChange={(e) =>
                            setOrderStatusSelections((prev) => ({
                              ...prev,
                              [ord.id]: e.target.value,
                            }))
                          }
                          className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-xs text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                        >
                          {ORDER_STATUSES.map((st) => (
                            <option key={st} value={st}>
                              {t(`orderStatus.${st}`, st)}
                            </option>
                          ))}
                        </select>

                        <label htmlFor={`ord-pay-${ord.id}`} className="sr-only">
                          {t("orders.paymentLabel", "Payment status")}
                        </label>
                        <select
                          id={`ord-pay-${ord.id}`}
                          value={selectedPayStatus}
                          onChange={(e) =>
                            setOrderPaymentSelections((prev) => ({
                              ...prev,
                              [ord.id]: e.target.value,
                            }))
                          }
                          className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-xs text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                        >
                          {PAYMENT_STATUSES.filter((st) => st !== "paid" || ord.payment_status === "paid").map((st) => (
                            <option key={st} value={st}>
                              {t(`paymentStatus.${st}`, st)}
                            </option>
                          ))}
                        </select>

                        <PrimaryButton
                          onClick={() => onOrderSave(ord.id, ord.order_status, ord.payment_status)}
                          disabled={isPending}
                        >
                          {t("common.save", "Save changes")}
                        </PrimaryButton>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* Users & Roles Tab */}
      {tab === "users" ? (
        <section aria-label={t("admin.tabs.users", "Users & Roles")} className="mt-6">
          <p className="mb-3 text-xs text-charcoal/70">
            {t(
              "admin.lastAdminNote",
              "Database triggers protect the last remaining administrator from demotion. Changing a verified weaver's role away from weaver revokes their verification.",
            )}
          </p>
          {profiles.length === 0 ? (
            <EmptyState title={t("admin.emptyUsers", "No user profiles")} />
          ) : (
            <ul className="space-y-3">
              {profiles.map((p) => {
                const selectedRole = roleSelections[p.id] ?? p.role;
                return (
                  <li
                    key={p.id}
                    className="flex flex-col gap-3 rounded-xl border border-taupe/40 bg-warm-white p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-semibold text-charcoal">
                        {p.full_name ?? p.id}
                        {p.id === currentAdminId ? ` (${t("admin.youLabel", "You")})` : ""}
                      </p>
                      <p className="text-xs text-charcoal/70">
                        {p.id} · {t("auth.preferredLanguage", "Language")}: {p.preferred_language}
                        {p.phone ? ` · ${p.phone}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label htmlFor={`role-${p.id}`} className="sr-only">
                        {t("customer.roleLabel", "Role")}
                      </label>
                      <select
                        id={`role-${p.id}`}
                        value={selectedRole}
                        onChange={(e) =>
                          setRoleSelections((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                        className="min-h-[44px] rounded-lg border border-taupe bg-warm-white px-3 py-2 text-sm text-charcoal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy"
                      >
                        {USER_ROLES.map((role) => (
                          <option key={role} value={role}>
                            {translateRole(role)}
                          </option>
                        ))}
                      </select>
                      <PrimaryButton
                        onClick={() => onRoleSave(p.id, p.role)}
                        disabled={isPending}
                      >
                        {t("common.save", "Save changes")}
                      </PrimaryButton>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
