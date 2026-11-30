import { CustomerOrdersView } from "@/components/CustomerOrdersView";
import { getCustomerOrders } from "@/lib/orders/queries";
import { requireRole } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

export default async function OrdersPage() {
  const { user, profile } = await requireRole(["customer"], "/orders");
  const result = await getCustomerOrders(user.id);

  return (
    <CustomerOrdersView
      orders={result.data}
      customerName={profile?.full_name ?? null}
      customerEmail={user.email ?? null}
      migrationMissing={result.migrationMissing}
      loadError={result.error}
    />
  );
}
