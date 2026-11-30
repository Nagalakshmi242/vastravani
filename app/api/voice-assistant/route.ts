import { NextResponse, type NextRequest } from "next/server";

import { getPublicCategories, getPublicProducts } from "@/lib/catalogue/queries";
import { DEFAULT_LANGUAGE, isLanguageCode } from "@/lib/i18n/languages";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { checkRateLimit, getClientRateLimitIdentifier } from "@/lib/security/rateLimit";
import { searchPublicCatalogue } from "@/lib/voice/assistant";

export async function POST(request: NextRequest) {
  const ip = getClientRateLimitIdentifier(request.headers);
  const rl = checkRateLimit({ key: `voice-assistant:${ip}`, limit: 30, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const rawQuery =
    body && typeof body === "object" && "query" in body && typeof body.query === "string"
      ? body.query.trim().slice(0, 300)
      : "";
  const rawLocale =
    body && typeof body === "object" && "locale" in body && typeof body.locale === "string"
      ? body.locale
      : DEFAULT_LANGUAGE;
  const locale = isLanguageCode(rawLocale) ? rawLocale : DEFAULT_LANGUAGE;

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      configured: false,
      answer: "",
      matches: [],
      activeCategories: [],
    });
  }

  const [catRes, prodRes] = await Promise.all([getPublicCategories(), getPublicProducts()]);

  if (catRes.error || prodRes.error) {
    return NextResponse.json(
      { error: "Could not search the live catalogue right now." },
      { status: 502 },
    );
  }

  const reply = searchPublicCatalogue({
    query: rawQuery,
    locale,
    products: prodRes.data,
    categories: catRes.data,
  });

  return NextResponse.json(reply);
}
