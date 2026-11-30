export { isSupabaseConfigured, getSupabaseUrl, getSupabasePublishableKey } from "./supabase/env";
export { createBrowserSupabaseClient, getBrowserSupabaseClient, getSupabaseClient } from "./supabase/client";

// Server-only client is intentionally NOT re-exported here to avoid accidental client imports.
// import { createServerSupabaseClient } from "@/lib/supabase/server";

// SUPABASE_SERVICE_ROLE_KEY is never referenced in browser/shared code.
