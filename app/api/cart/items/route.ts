import { NextResponse, type NextRequest } from "next/server";

import { getPublicProductsByIds } from "@/lib/catalogue/queries";
import { isUuid } from "@/lib/catalogue/validation";
import { MAX_CART_LINES } from "@/lib/orders/cart";
import { checkRateLimit, getClientRateLimitIdentifier } from "@/lib/security/rateLimit";

export async function POST(request: NextRequest) {
  const ip = getClientRateLimitIdentifier(request.headers);
  const rl = checkRateLimit({ key: `cart-items:${ip}`, limit: 60, windowMs: 60_000 });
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

  const rawIds =
    body && typeof body === "object" && "productIds" in body && Array.isArray(body.productIds)
      ? body.productIds
      : [];

  const validIds = Array.from(
    new Set(
      rawIds
        .filter((v): v is string => typeof v === "string")
        .map((v) => v.trim())
        .filter((v) => isUuid(v)),
    ),
  ).slice(0, MAX_CART_LINES);

  const result = await getPublicProductsByIds(validIds);
  if (result.error) {
    return NextResponse.json({ error: result.error }, { status: 502 });
  }

  return NextResponse.json({
    configured: result.configured,
    products: result.data,
  });
}
