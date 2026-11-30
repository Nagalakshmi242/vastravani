import { CustomerDashboardClient } from "@/app/customer/CustomerDashboardClient";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Address } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function CustomerPage() {
  const { user, profile } = await requireRole(["customer"], "/customer");
  const supabase = await createServerSupabaseClient();

  const { data, error } = await supabase
    .from("addresses")
    .select("id, user_id, address_line, city, state, postal_code, country, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <CustomerDashboardClient
      email={user.email ?? null}
      profile={profile}
      addresses={(data as Address[] | null) ?? []}
      loadError={error ? "Could not load saved addresses." : null}
    />
  );
}
