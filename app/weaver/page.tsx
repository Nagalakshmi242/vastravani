import {
  WeaverDashboardClient,
  type WeaverOwnedProduct,
} from "@/app/weaver/WeaverDashboardClient";
import { resolveSignedImageUrls, type PublicProductImage } from "@/lib/catalogue/queries";
import { getWeaverOrderFulfilments } from "@/lib/orders/queries";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Category, Product, ProductImage, WeaverProfile } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function WeaverPage() {
  const { user, profile } = await requireRole(["weaver"], "/weaver");
  const supabase = await createServerSupabaseClient();

  const [weaverRes, catRes, prodRes, orderRes] = await Promise.all([
    supabase
      .from("weaver_profiles")
      .select(
        "id, user_id, business_name, description, location, experience_years, verification_status, created_at, updated_at",
      )
      .eq("user_id", user.id)
      .maybeSingle(),
    supabase
      .from("categories")
      .select("id, name, slug, description, is_active, created_at")
      .eq("is_active", true)
      .order("name", { ascending: true }),
    supabase
      .from("products")
      .select(
        "id, weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status, created_at, updated_at",
      )
      .eq("weaver_id", user.id)
      .order("created_at", { ascending: false }),
    getWeaverOrderFulfilments(user.id),
  ]);

  const rawProducts = (prodRes.data as Product[] | null) ?? [];
  const productIds = rawProducts.map((p) => p.id);

  let hydratedProducts: WeaverOwnedProduct[] = rawProducts.map((p) => ({ ...p, images: [] }));
  if (productIds.length > 0) {
    const { data: imgRows } = await supabase
      .from("product_images")
      .select("id, product_id, storage_path, alt_text, display_order")
      .in("product_id", productIds)
      .order("display_order", { ascending: true });

    const rawImages = (imgRows as ProductImage[] | null) ?? [];
    const urlMap = await resolveSignedImageUrls(
      supabase,
      rawImages.map((i) => i.storage_path),
    );

    const byProduct = new Map<string, PublicProductImage[]>();
    for (const img of rawImages) {
      const list = byProduct.get(img.product_id) ?? [];
      list.push({ ...img, signedUrl: urlMap.get(img.storage_path) ?? null });
      byProduct.set(img.product_id, list);
    }

    hydratedProducts = rawProducts.map((p) => ({
      ...p,
      images: byProduct.get(p.id) ?? [],
    }));
  }

  const loadError =
    weaverRes.error || catRes.error || prodRes.error ? "Could not load weaver studio data." : null;

  return (
    <WeaverDashboardClient
      displayName={profile?.full_name ?? user.email ?? "Weaver"}
      profile={profile}
      weaverProfile={(weaverRes.data as WeaverProfile | null) ?? null}
      categories={(catRes.data as Category[] | null) ?? []}
      products={hydratedProducts}
      orderFulfilments={orderRes.data}
      ordersMigrationMissing={orderRes.migrationMissing}
      loadError={loadError}
    />
  );
}
