import type { ReactNode } from "react";

import { requireRole } from "@/lib/supabase/auth";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  // Server-side admin check; role cannot be self-assigned; DB RLS also enforces admin privileges.
  await requireRole(["admin"], "/admin");
  return <>{children}</>;
}
