import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";

import { getSupabasePublishableKey, getSupabaseUrl } from "./env";

/**
 * Server Supabase client for Next.js App Router.
 * Uses public URL + publishable key only. No service-role key. RLS still applies.
 * Cookie `set` is wrapped in try/catch because Server Components cannot always set cookies;
 * middleware refreshes session cookies.
 */
export async function createServerSupabaseClient(): Promise<SupabaseClient> {
  const cookieStore = await cookies();

  return createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options);
          });
        } catch {
          // Called from a Server Component; middleware will refresh cookies.
        }
      },
    },
  });
}

export async function getServerSupabaseClient(): Promise<SupabaseClient> {
  return createServerSupabaseClient();
}
