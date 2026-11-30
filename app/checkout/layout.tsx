import type { ReactNode } from "react";

import { requireRole } from "@/lib/supabase/auth";

export default async function CheckoutLayout({ children }: { children: ReactNode }) {
  await requireRole(["customer"], "/checkout");
  return <>{children}</>;
}
