/**
 * Supabase environment.
 *
 * Required public variables (set in `.env.local`, never commit real values):
 *   NEXT_PUBLIC_SUPABASE_URL
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 *
 * `SUPABASE_SERVICE_ROLE_KEY` is SERVER-ONLY and is intentionally NOT read here.
 * Never prefix it with NEXT_PUBLIC_. Never import it in client code. No secrets are logged.
 */

function readTrimmedEnv(value: string | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function isValidHttpUrl(value: string): boolean {
  if (!value) return false;
  const lower = value.toLowerCase();
  if (
    lower.includes("your-project") ||
    lower.includes("your_supabase") ||
    lower.includes("placeholder") ||
    lower.includes("<") ||
    lower.includes(">")
  ) {
    return false;
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function getSupabaseUrl(): string {
  const url = readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL. Set it in .env.local.");
  }
  return url;
}

export function getSupabasePublishableKey(): string {
  const key =
    readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

  if (!key) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. Set it in .env.local. (NEXT_PUBLIC_SUPABASE_ANON_KEY is an optional legacy fallback.)",
    );
  }

  return key;
}

export function isSupabaseConfigured(): boolean {
  const url = readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const key =
    readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) ||
    readTrimmedEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return isValidHttpUrl(url) && key.length > 0;
}

// SUPABASE_SERVICE_ROLE_KEY is not referenced in this shared module.
