import type { ReactNode } from "react";

import { requireRole } from "@/lib/supabase/auth";

export default async function CustomerLayout({ children }: { children: ReactNode }) {
  // Server-side role check; customer features require customer role. Not just hiding UI.
  await requireRole(["customer"], "/customer");
  return <>{children}</>;
}
