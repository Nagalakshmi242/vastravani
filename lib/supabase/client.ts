"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

import { getSupabasePublishableKey, getSupabaseUrl } from "./env";

let browserClient: SupabaseClient | undefined;

/**
 * Browser Supabase client.
 * Uses only public URL + publishable/anon key. Never service-role. Safe because RLS is enforced.
 */
export function createBrowserSupabaseClient(): SupabaseClient {
  if (browserClient) return browserClient;

  browserClient = createBrowserClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  });

  return browserClient;
}

export function getBrowserSupabaseClient(): SupabaseClient {
  return createBrowserSupabaseClient();
}

/** Backwards-compatible name from Stage 2. */
export function getSupabaseClient(): SupabaseClient {
  return createBrowserSupabaseClient();
}
