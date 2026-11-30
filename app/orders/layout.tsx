import type { ReactNode } from "react";

import { requireRole } from "@/lib/supabase/auth";

export default async function OrdersLayout({ children }: { children: ReactNode }) {
  await requireRole(["customer"], "/orders");
  return <>{children}</>;
}
