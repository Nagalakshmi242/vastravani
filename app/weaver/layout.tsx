import type { ReactNode } from "react";

import { requireRole } from "@/lib/supabase/auth";

export default async function WeaverLayout({ children }: { children: ReactNode }) {
  // Server-side role check; weaver features require weaver role. Unverified weavers are not verified.
  await requireRole(["weaver"], "/weaver");
  return <>{children}</>;
}
