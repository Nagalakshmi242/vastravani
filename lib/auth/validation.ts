import { PREFERRED_LANGUAGES, type PreferredLanguage } from "@/lib/supabase/types";

export type AccountType = "customer" | "weaver";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

export function isValidPassword(value: string): boolean {
  // Supabase manages password hashing; we only validate shape. Min 8, max 72.
  return value.length >= 8 && value.length <= 72;
}

export function isValidFullName(value: string): boolean {
  const v = value.trim();
  return v.length >= 2 && v.length <= 100;
}

export function isValidBusinessName(value: string): boolean {
  const v = value.trim();
  return v.length >= 2 && v.length <= 120;
}

export function isValidLocation(value: string): boolean {
  return value.trim().length <= 200;
}

export function isPreferredLanguage(value: string): value is PreferredLanguage {
  return (PREFERRED_LANGUAGES as readonly string[]).includes(value);
}

export function isAccountType(value: string): value is AccountType {
  return value === "customer" || value === "weaver";
}

export function safePreferredLanguage(value: string | null | undefined): PreferredLanguage {
  return value && isPreferredLanguage(value) ? value : "en";
}

/** Reject unexpected fields; callers only read known keys. No role is accepted. */
export function readString(value: unknown): string {
  return typeof value === "string" ? value : "";
}

/** Server-auth callback `next` sanitisation re-exported for convenience. */
export function safeNextPath(value: string | null, fallback = "/"): string {
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("://")) return fallback;
  return value;
}
