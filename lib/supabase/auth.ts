import { redirect } from "next/navigation";

import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createServerSupabaseClient } from "./server";
import type { CurrentAuth, Profile, UserRole } from "./types";
import { USER_ROLES } from "./types";
import { safeNextPath } from "./middleware";

export { safeNextPath };

export async function getCurrentUser(supabase?: SupabaseClient): Promise<User | null> {
  const client = supabase ?? (await createServerSupabaseClient());
  const {
    data: { user },
  } = await client.auth.getUser();
  return user ?? null;
}

export async function getCurrentProfile(user: User, supabase?: SupabaseClient): Promise<Profile | null> {
  const client = supabase ?? (await createServerSupabaseClient());
  const { data, error } = await client
    .from("profiles")
    .select("id, full_name, phone, preferred_language, role, created_at, updated_at")
    .eq("id", user.id)
    .maybeSingle();

  if (error) return null; // Do not leak DB errors; unverified/missing profile => not privileged.
  return (data as Profile | null) ?? null;
}

export async function getCurrentAuth(supabase?: SupabaseClient): Promise<CurrentAuth | null> {
  const client = supabase ?? (await createServerSupabaseClient());
  const user = await getCurrentUser(client);
  if (!user) return null;

  const profile = await getCurrentProfile(user, client);
  return { user, profile };
}

export function isAdminProfile(profile: Profile | null): boolean {
  return profile?.role === "admin";
}

export function isWeaverProfile(profile: Profile | null): boolean {
  return profile?.role === "weaver";
}

export async function requireAuth(nextPath?: string): Promise<CurrentAuth> {
  const auth = await getCurrentAuth();
  if (!auth) {
    const next = safeNextPath(nextPath ?? null, "/");
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }
  return auth;
}

export async function requireRole(roles: UserRole[], nextPath?: string): Promise<CurrentAuth> {
  const auth = await requireAuth(nextPath);

  const role = auth.profile?.role;
  if (!role || !USER_ROLES.includes(role) || !roles.includes(role)) {
    // Authenticated but wrong role. Do not reveal whether a profile exists.
    redirect("/");
  }

  return auth;
}

export async function requireAdmin(nextPath?: string): Promise<CurrentAuth> {
  return requireRole(["admin"], nextPath);
}

export async function signOutServer(): Promise<void> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
}
