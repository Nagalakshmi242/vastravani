import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { getSupabaseUrl, isSupabaseConfigured } from "./env";

/**
 * Strictly server-only service-role Supabase client.
 * Used ONLY by verified server payment settlement and webhook handlers where no user session exists.
 * Never import in client components or expose SUPABASE_SERVICE_ROLE_KEY to the browser.
 */
export function isServiceRoleConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  return isSupabaseConfigured() && key.length > 0;
}

export function createServiceRoleSupabaseClient(): SupabaseClient {
  if (typeof window !== "undefined") {
    throw new Error("createServiceRoleSupabaseClient must never be called in the browser.");
  }

  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    throw new Error("Missing SUPABASE_SERVICE_ROLE_KEY on server.");
  }

  return createClient(getSupabaseUrl(), serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
