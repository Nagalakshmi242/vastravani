import { AdminDashboardClient } from "@/app/admin/AdminDashboardClient";
import { getAdminOrders } from "@/lib/orders/queries";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Category, Product, Profile, WeaverProfile } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const { user, profile } = await requireRole(["admin"], "/admin");
  const supabase = await createServerSupabaseClient();

  const [catRes, weaverRes, profRes, prodRes, ordersRes] = await Promise.all([
    supabase
      .from("categories")
      .select("id, name, slug, description, is_active, created_at")
      .order("name", { ascending: true }),
    supabase
      .from("weaver_profiles")
      .select(
        "id, user_id, business_name, description, location, experience_years, verification_status, created_at, updated_at",
      )
      .order("created_at", { ascending: false }),
    supabase
      .from("profiles")
      .select("id, full_name, phone, preferred_language, role, created_at, updated_at")
      .order("created_at", { ascending: false }),
    supabase
      .from("products")
      .select(
        "id, weaver_id, category_id, name, description, price, material, available_colours, customisable, availability_status, created_at, updated_at",
      )
      .order("created_at", { ascending: false }),
    getAdminOrders(50),
  ]);

  const loadError =
    catRes.error || weaverRes.error || profRes.error || prodRes.error || ordersRes.error
      ? "Could not load one or more admin management datasets."
      : null;

  return (
    <AdminDashboardClient
      currentAdminId={user.id}
      displayName={profile?.full_name ?? user.email ?? "Admin"}
      categories={(catRes.data as Category[] | null) ?? []}
      weavers={(weaverRes.data as WeaverProfile[] | null) ?? []}
      profiles={(profRes.data as Profile[] | null) ?? []}
      products={(prodRes.data as Product[] | null) ?? []}
      orders={ordersRes.data}
      ordersMigrationMissing={ordersRes.migrationMissing}
      loadError={loadError}
    />
  );
}
