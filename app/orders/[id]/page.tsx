import { notFound } from "next/navigation";

import { CustomerOrdersView } from "@/components/CustomerOrdersView";
import { getCustomerOrderById } from "@/lib/orders/queries";
import { requireRole } from "@/lib/supabase/auth";

export const dynamic = "force-dynamic";

type OrderDetailPageProps = {
  params: Promise<{ id: string }>;
};

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const { id } = await params;
  const { user, profile } = await requireRole(["customer"], `/orders/${id}`);
  const result = await getCustomerOrderById(user.id, id);

  if (!result.migrationMissing && !result.error && !result.data) {
    notFound();
  }

  return (
    <CustomerOrdersView
      orders={result.data ? [result.data] : []}
      customerName={profile?.full_name ?? null}
      customerEmail={user.email ?? null}
      migrationMissing={result.migrationMissing}
      loadError={result.error}
      singleOrderMode
    />
  );
}
