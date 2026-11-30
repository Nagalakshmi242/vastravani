import { CheckoutView } from "@/components/CheckoutView";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Address } from "@/lib/supabase/types";

export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const { user, profile } = await requireRole(["customer"], "/checkout");
  const supabase = await createServerSupabaseClient();

  const { data } = await supabase
    .from("addresses")
    .select("id, user_id, address_line, city, state, postal_code, country, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return (
    <CheckoutView
      customerName={profile?.full_name ?? null}
      customerEmail={user.email ?? null}
      addresses={(data as Address[] | null) ?? []}
    />
  );
}
