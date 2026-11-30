import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getSupabasePublishableKey, getSupabaseUrl, isSupabaseConfigured } from "./env";

const PROTECTED_PREFIXES = ["/customer", "/weaver", "/admin", "/checkout", "/orders"] as const;

export function isProtectedPath(pathname: string): boolean {
  return PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

export function isAdminPath(pathname: string): boolean {
  return pathname === "/admin" || pathname.startsWith("/admin/");
}

export function safeNextPath(value: string | null, fallback = "/"): string {
  if (!value) return fallback;
  // Allow only same-origin absolute paths; block open redirects.
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://")) return fallback;
  return value;
}

/**
 * Refreshes Supabase session cookies and returns a response + user.
 * Role checks are NOT done here only; protected pages also call requireRole on the server
 * and the database enforces RLS. Middleware is not a security boundary by itself.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const pathname = request.nextUrl.pathname;

  if (!isSupabaseConfigured()) {
    if (isProtectedPath(pathname)) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("next", safeNextPath(pathname));
      return { response: NextResponse.redirect(url), user: null };
    }
    return { response, user: null };
  }

  const supabase = createServerClient(getSupabaseUrl(), getSupabasePublishableKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Always verify with getUser(); do not trust session object alone.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user && isProtectedPath(pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", safeNextPath(pathname));
    return { response: NextResponse.redirect(url), user };
  }

  return { response, user };
}
