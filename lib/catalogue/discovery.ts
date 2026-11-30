import type { PublicProductItem, PublicWeaverSummary } from "@/lib/catalogue/queries";
import { rupeesToPaise } from "@/lib/format";
import { expandSearchTokens } from "@/lib/voice/assistant";

export type ShopSortKey = "relevance" | "newest" | "priceLow" | "priceHigh";

export type ShopFilterOptions = {
  query: string;
  categorySlug: string;
  material: string;
  weaverId: string;
  minPriceRupees: string;
  maxPriceRupees: string;
  customisableOnly: boolean;
  sort: ShopSortKey;
};

export const SHOP_PAGE_SIZE = 12;

export function scoreProductRelevance(product: PublicProductItem, rawQuery: string): number {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return 0;

  const tokens = expandSearchTokens(q);
  const name = product.name.toLowerCase();
  const category = `${product.categoryName ?? ""} ${product.categorySlug ?? ""}`.toLowerCase();
  const material = (product.material ?? "").toLowerCase();
  const colours = product.available_colours.join(" ").toLowerCase();
  const weaver = `${product.weaverBusinessName ?? ""} ${product.weaverLocation ?? ""}`.toLowerCase();
  const description = (product.description ?? "").toLowerCase();

  let score = 0;
  if (name.includes(q)) score += 12;
  if (category.includes(q)) score += 8;
  if (material.includes(q)) score += 7;
  if (colours.includes(q)) score += 5;
  if (weaver.includes(q)) score += 5;
  if (description.includes(q)) score += 3;

  for (const token of tokens) {
    if (name.includes(token)) score += 4;
    else if (category.includes(token) || material.includes(token)) score += 3;
    else if (colours.includes(token) || weaver.includes(token) || description.includes(token)) score += 1;
  }

  return score;
}

export function filterAndSortPublicProducts(
  products: PublicProductItem[],
  options: ShopFilterOptions,
): PublicProductItem[] {
  // Defence-in-depth: never expose non-active or unverified weaver products publicly.
  let items = products.filter(
    (p) => p.availability_status === "active" && p.weaverVerified === true,
  );

  if (options.categorySlug && options.categorySlug !== "all") {
    items = items.filter((p) => p.categorySlug === options.categorySlug);
  }

  if (options.material && options.material !== "all") {
    const targetMaterial = options.material.trim().toLowerCase();
    items = items.filter((p) => (p.material ?? "").trim().toLowerCase() === targetMaterial);
  }

  if (options.weaverId && options.weaverId !== "all") {
    items = items.filter((p) => p.weaver_id === options.weaverId);
  }

  if (options.customisableOnly) {
    items = items.filter((p) => p.customisable === true);
  }

  const minPaise = options.minPriceRupees.trim()
    ? rupeesToPaise(options.minPriceRupees.trim())
    : null;
  const maxPaise = options.maxPriceRupees.trim()
    ? rupeesToPaise(options.maxPriceRupees.trim())
    : null;

  if (minPaise !== null) {
    items = items.filter((p) => p.price >= minPaise);
  }
  if (maxPaise !== null) {
    items = items.filter((p) => p.price <= maxPaise);
  }

  const q = options.query.trim();
  const scored = items.map((product) => ({
    product,
    relevance: q ? scoreProductRelevance(product, q) : 0,
  }));

  const matched = q ? scored.filter((entry) => entry.relevance > 0) : scored;

  matched.sort((a, b) => {
    if (options.sort === "relevance" && q) {
      if (b.relevance !== a.relevance) return b.relevance - a.relevance;
    }
    if (options.sort === "priceLow") {
      return a.product.price - b.product.price;
    }
    if (options.sort === "priceHigh") {
      return b.product.price - a.product.price;
    }
    return new Date(b.product.created_at).getTime() - new Date(a.product.created_at).getTime();
  });

  return matched.map((entry) => entry.product);
}

export function extractDistinctMaterials(products: PublicProductItem[]): string[] {
  const seen = new Map<string, string>();
  for (const p of products) {
    if (p.availability_status !== "active" || !p.weaverVerified) continue;
    const raw = (p.material ?? "").trim();
    if (!raw) continue;
    const key = raw.toLowerCase();
    if (!seen.has(key)) seen.set(key, raw);
  }
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b));
}

export function extractDistinctWeavers(
  products: PublicProductItem[],
): Array<{ id: string; name: string }> {
  const seen = new Map<string, string>();
  for (const p of products) {
    if (p.availability_status !== "active" || !p.weaverVerified) continue;
    if (!seen.has(p.weaver_id)) {
      seen.set(p.weaver_id, p.weaverBusinessName ?? "Verified Weaver");
    }
  }
  return Array.from(seen.entries())
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function paginateItems<T>(
  items: T[],
  page: number,
  pageSize = SHOP_PAGE_SIZE,
): { items: T[]; page: number; totalPages: number; totalItems: number } {
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Math.floor(page)), totalPages);
  const start = (safePage - 1) * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: safePage,
    totalPages,
    totalItems,
  };
}

export function filterPublicWeavers<T extends PublicWeaverSummary>(
  weavers: T[],
  query: string,
): T[] {
  const verified = weavers.filter((w) => w.verification_status === "verified");
  const q = query.trim().toLowerCase();
  if (!q) return verified;

  return verified.filter((w) => {
    const hay = [w.business_name ?? "", w.location ?? "", w.description ?? ""]
      .join(" ")
      .toLowerCase();
    return hay.includes(q);
  });
}
