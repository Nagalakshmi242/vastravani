import type { SupabaseClient } from "@supabase/supabase-js";

import { isUuid } from "@/lib/catalogue/validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Category, Product, ProductImage, WeaverProfile } from "@/lib/supabase/types";

export const PRODUCT_IMAGES_BUCKET = "product-images";

export type PublicProductImage = ProductImage & {
  signedUrl: string | null;
};

export type PublicProductItem = Product & {
  categoryName: string | null;
  categorySlug: string | null;
  weaverBusinessName: string | null;
  weaverLocation: string | null;
  weaverVerified: boolean;
  images: PublicProductImage[];
};

export type PublicWeaverSummary = Pick<
  WeaverProfile,
  "id" | "user_id" | "business_name" | "description" | "location" | "experience_years" | "verification_status"
> & {
  activeProductCount?: number;
};

export type CatalogueFetchResult<T> = {
  configured: boolean;
  error: string | null;
  data: T;
};

/**
 * Generates short-lived signed URLs for product image storage paths.
 * Fails gracefully (returns null URLs) if Storage bucket is not yet created or unreachable.
 */
export async function resolveSignedImageUrls(
  supabase: SupabaseClient,
  storagePaths: string[],
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = Array.from(new Set(storagePaths.filter(Boolean)));
  if (unique.length === 0) return map;

  try {
    const { data, error } = await supabase.storage
      .from(PRODUCT_IMAGES_BUCKET)
      .createSignedUrls(unique, 3600);

    if (error || !data) return map;
    for (const item of data) {
      if (item.path && item.signedUrl) {
        map.set(item.path, item.signedUrl);
      }
    }
  } catch {
    // Storage bucket may not exist yet before 0002_stage4_storage.sql is applied.
  }

  return map;
}

function logSafeQueryFailure(scope: string, err: unknown): void {
  if (!err || typeof err !== "object") {
    console.error(`[catalogue:${scope}] query failed`);
    return;
  }
  const maybeErr = err as { code?: unknown; message?: unknown };
  const code = typeof maybeErr.code === "string" ? maybeErr.code : "unknown";
  const message = typeof maybeErr.message === "string" ? maybeErr.message : "unknown error";
  console.error(`[catalogue:${scope}] failed (${code}): ${message}`);
}

export async function getPublicCategories(): Promise<CatalogueFetchResult<Category[]>> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("categories")
      .select("id, name, slug, description, is_active, created_at")
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (error) {
      logSafeQueryFailure("categories", error);
      return { configured: true, error: "Could not load categories from database.", data: [] };
    }
    return { configured: true, error: null, data: (data as Category[] | null) ?? [] };
  } catch (err) {
    logSafeQueryFailure("categories", err);
    return { configured: true, error: "Could not load categories from database.", data: [] };
  }
}

export async function getPublicWeavers(limit?: number): Promise<CatalogueFetchResult<PublicWeaverSummary[]>> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("weaver_profiles")
      .select("id, user_id, business_name, description, location, experience_years, verification_status")
      .eq("verification_status", "verified")
      .order("created_at", { ascending: false });

    if (typeof limit === "number" && limit > 0) {
      query = query.limit(limit);
    }

    const { data, error } = await query;

    if (error) {
      logSafeQueryFailure("weavers", error);
      return { configured: true, error: "Could not load weavers from database.", data: [] };
    }
    const rows = (data as PublicWeaverSummary[] | null) ?? [];
    if (rows.length === 0) {
      return { configured: true, error: null, data: [] };
    }

    const [verifiedChecks, activeProdsRes] = await Promise.all([
      Promise.all(
        rows.map(async (w) => {
          const { data: isVerified, error: verifErr } = await supabase.rpc("is_verified_weaver", {
            product_weaver_id: w.user_id,
          });
          return !verifErr && isVerified === true;
        }),
      ),
      supabase
        .from("products")
        .select("weaver_id")
        .eq("availability_status", "active")
        .in(
          "weaver_id",
          rows.map((r) => r.user_id),
        ),
    ]);

    const countMap = new Map<string, number>();
    for (const p of (activeProdsRes.data as Array<{ weaver_id: string }> | null) ?? []) {
      countMap.set(p.weaver_id, (countMap.get(p.weaver_id) ?? 0) + 1);
    }

    return {
      configured: true,
      error: null,
      data: rows
        .filter((_, idx) => verifiedChecks[idx])
        .map((w) => ({ ...w, activeProductCount: countMap.get(w.user_id) ?? 0 })),
    };
  } catch (err) {
    logSafeQueryFailure("weavers", err);
    return { configured: true, error: "Could not load weavers from database.", data: [] };
  }
}

async function hydrateProducts(
  supabase: SupabaseClient,
  rows: Product[],
): Promise<PublicProductItem[]> {
  if (rows.length === 0) return [];

  const categoryIds = Array.from(new Set(rows.map((p) => p.category_id).filter((id): id is string => Boolean(id))));
  const weaverIds = Array.from(new Set(rows.map((p) => p.weaver_id)));
  const productIds = rows.map((p) => p.id);

  const [catRes, weaverRes, imgRes, verifiedEntries] = await Promise.all([
    categoryIds.length > 0
      ? supabase.from("categories").select("id, name, slug").in("id", categoryIds)
      : Promise.resolve({ data: [], error: null }),
    weaverIds.length > 0
      ? supabase
          .from("weaver_profiles")
          .select("user_id, business_name, location, verification_status")
          .in("user_id", weaverIds)
          .eq("verification_status", "verified")
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("product_images")
      .select("id, product_id, storage_path, alt_text, display_order")
      .in("product_id", productIds)
      .order("display_order", { ascending: true }),
    Promise.all(
      weaverIds.map(async (wid) => {
        const { data, error } = await supabase.rpc("is_verified_weaver", {
          product_weaver_id: wid,
        });
        return [wid, !error && data === true] as const;
      }),
    ),
  ]);

  const catMap = new Map<string, { name: string; slug: string }>();
  for (const c of (catRes.data as Array<{ id: string; name: string; slug: string }> | null) ?? []) {
    catMap.set(c.id, { name: c.name, slug: c.slug });
  }

  const weaverMap = new Map<
    string,
    { business_name: string | null; location: string | null; verification_status: string }
  >();
  for (const w of
    (weaverRes.data as Array<{
      user_id: string;
      business_name: string | null;
      location: string | null;
      verification_status: string;
    }> | null) ?? []) {
    weaverMap.set(w.user_id, {
      business_name: w.business_name,
      location: w.location,
      verification_status: w.verification_status,
    });
  }

  const verifiedMap = new Map<string, boolean>(verifiedEntries);

  const rawImages = (imgRes.data as ProductImage[] | null) ?? [];
  const urlMap = await resolveSignedImageUrls(
    supabase,
    rawImages.map((img) => img.storage_path),
  );

  const imagesByProduct = new Map<string, PublicProductImage[]>();
  for (const img of rawImages) {
    const list = imagesByProduct.get(img.product_id) ?? [];
    list.push({ ...img, signedUrl: urlMap.get(img.storage_path) ?? null });
    imagesByProduct.set(img.product_id, list);
  }

  return rows.map((p) => {
    const cat = p.category_id ? catMap.get(p.category_id) : undefined;
    const weaver = weaverMap.get(p.weaver_id);
    const weaverVerified =
      Boolean(verifiedMap.get(p.weaver_id)) && weaver?.verification_status === "verified";
    return {
      ...p,
      available_colours: Array.isArray(p.available_colours) ? p.available_colours : [],
      categoryName: cat?.name ?? null,
      categorySlug: cat?.slug ?? null,
      weaverBusinessName: weaver?.business_name ?? null,
      weaverLocation: weaver?.location ?? null,
      weaverVerified,
      images: imagesByProduct.get(p.id) ?? [],
    };
  });
}

export async function getPublicProducts(options?: {
  limit?: number;
  weaverId?: string;
}): Promise<CatalogueFetchResult<PublicProductItem[]>> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    let query = supabase
      .from("products")
      .select(
        "id, weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status, created_at, updated_at",
      )
      .eq("availability_status", "active")
      .order("created_at", { ascending: false });

    if (options?.weaverId) {
      if (!isUuid(options.weaverId)) {
        return { configured: true, error: null, data: [] };
      }
      query = query.eq("weaver_id", options.weaverId);
    }
    if (options?.limit) {
      query = query.limit(options.limit);
    }

    const { data, error } = await query;
    if (error) {
      logSafeQueryFailure("products", error);
      return { configured: true, error: "Could not load products from database.", data: [] };
    }

    const hydrated = (await hydrateProducts(supabase, (data as Product[] | null) ?? [])).filter(
      (p) => p.availability_status === "active" && p.weaverVerified,
    );
    return { configured: true, error: null, data: hydrated };
  } catch (err) {
    logSafeQueryFailure("products", err);
    return { configured: true, error: "Could not load products from database.", data: [] };
  }
}

export async function getPublicProductsByIds(
  ids: string[],
): Promise<CatalogueFetchResult<PublicProductItem[]>> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: [] };
  }

  const validIds = Array.from(new Set(ids.map((id) => id.trim()).filter((id) => isUuid(id)))).slice(
    0,
    25,
  );
  if (validIds.length === 0) {
    return { configured: true, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status, created_at, updated_at",
      )
      .in("id", validIds)
      .eq("availability_status", "active");

    if (error) {
      logSafeQueryFailure("productsByIds", error);
      return { configured: true, error: "Could not load cart products from database.", data: [] };
    }

    const hydrated = (await hydrateProducts(supabase, (data as Product[] | null) ?? [])).filter(
      (p) => p.availability_status === "active" && p.weaverVerified,
    );
    return { configured: true, error: null, data: hydrated };
  } catch (err) {
    logSafeQueryFailure("productsByIds", err);
    return { configured: true, error: "Could not load cart products from database.", data: [] };
  }
}

export async function getPublicProductById(
  id: string,
): Promise<CatalogueFetchResult<PublicProductItem | null>> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: null };
  }
  if (!isUuid(id)) {
    return { configured: true, error: null, data: null };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("products")
      .select(
        "id, weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status, created_at, updated_at",
      )
      .eq("id", id)
      .eq("availability_status", "active")
      .maybeSingle();

    if (error) {
      logSafeQueryFailure("productById", error);
      return { configured: true, error: "Could not load product from database.", data: null };
    }
    if (!data) {
      return { configured: true, error: null, data: null };
    }

    const [hydrated] = await hydrateProducts(supabase, [data as Product]);
    if (!hydrated || hydrated.availability_status !== "active" || !hydrated.weaverVerified) {
      return { configured: true, error: null, data: null };
    }
    return { configured: true, error: null, data: hydrated };
  } catch (err) {
    logSafeQueryFailure("productById", err);
    return { configured: true, error: "Could not load product from database.", data: null };
  }
}

export async function getPublicWeaverByUserId(userId: string): Promise<
  CatalogueFetchResult<{
    weaver: PublicWeaverSummary | null;
    products: PublicProductItem[];
  }>
> {
  if (!isSupabaseConfigured()) {
    return { configured: false, error: null, data: { weaver: null, products: [] } };
  }
  if (!isUuid(userId)) {
    return { configured: true, error: null, data: { weaver: null, products: [] } };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: weaverData, error: weaverError } = await supabase
      .from("weaver_profiles")
      .select("id, user_id, business_name, description, location, experience_years, verification_status")
      .eq("user_id", userId)
      .eq("verification_status", "verified")
      .maybeSingle();

    if (weaverError) {
      logSafeQueryFailure("weaverByUserId", weaverError);
      return {
        configured: true,
        error: "Could not load weaver profile from database.",
        data: { weaver: null, products: [] },
      };
    }

    if (!weaverData) {
      return { configured: true, error: null, data: { weaver: null, products: [] } };
    }

    const { data: isVerified, error: verifErr } = await supabase.rpc("is_verified_weaver", {
      product_weaver_id: userId,
    });
    if (verifErr || isVerified !== true) {
      return { configured: true, error: null, data: { weaver: null, products: [] } };
    }

    const productsRes = await getPublicProducts({ weaverId: userId });
    return {
      configured: true,
      error: productsRes.error,
      data: {
        weaver: weaverData as PublicWeaverSummary,
        products: productsRes.data,
      },
    };
  } catch (err) {
    logSafeQueryFailure("weaverByUserId", err);
    return {
      configured: true,
      error: "Could not load weaver profile from database.",
      data: { weaver: null, products: [] },
    };
  }
}

