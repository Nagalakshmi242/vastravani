import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/catalogue/validation";
import { verifyRazorpayCheckoutSignature } from "@/lib/payments/razorpay";
import { checkRateLimit, getClientRateLimitIdentifier } from "@/lib/security/rateLimit";
import { getCurrentAuth } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleSupabaseClient, isServiceRoleConfigured } from "@/lib/supabase/service";

export async function POST(request: NextRequest) {
  const ip = getClientRateLimitIdentifier(request.headers);
  const rl = checkRateLimit({ key: `rzp-verify:${ip}`, limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification requests. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const auth = await getCurrentAuth();
  if (!auth || auth.profile?.role !== "customer") {
    return NextResponse.json({ error: "Customer authentication required." }, { status: 401 });
  }

  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (!keySecret || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Payment verification is not configured on the server." },
      { status: 503 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
  }

  const obj = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const orderId = typeof obj.orderId === "string" ? obj.orderId.trim() : "";
  const razorpayOrderId = typeof obj.razorpay_order_id === "string" ? obj.razorpay_order_id.trim() : "";
  const razorpayPaymentId = typeof obj.razorpay_payment_id === "string" ? obj.razorpay_payment_id.trim() : "";
  const razorpaySignature = typeof obj.razorpay_signature === "string" ? obj.razorpay_signature.trim() : "";

  if (!isUuid(orderId) || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return NextResponse.json({ error: "Incomplete payment verification fields." }, { status: 400 });
  }

  // Verify the customer owns this order before touching settlement.
  const userClient = await createServerSupabaseClient();
  const { data: ownedOrder } = await userClient
    .from("orders")
    .select("id, customer_id, order_status, payment_status, total_paise")
    .eq("id", orderId)
    .eq("customer_id", auth.user.id)
    .maybeSingle();

  if (!ownedOrder) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const sigValid = verifyRazorpayCheckoutSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    keySecret,
  });

  if (!sigValid) {
    return NextResponse.json({ error: "Invalid payment signature." }, { status: 400 });
  }

  const serviceClient = createServiceRoleSupabaseClient();
  const { data: outcome, error: rpcErr } = await serviceClient.rpc("settle_razorpay_payment_paid", {
    p_order_id: orderId,
    p_provider_order_id: razorpayOrderId,
    p_provider_payment_id: razorpayPaymentId,
    p_amount_paise: ownedOrder.total_paise,
    p_verified_via: "checkout_signature",
  });

  if (rpcErr) {
    return NextResponse.json({ error: "Could not settle verified payment." }, { status: 500 });
  }

  if (outcome === "not_found") {
    return NextResponse.json({ error: "Payment transaction not found." }, { status: 400 });
  }

  if (outcome === "cancelled_order_late_payment") {
    return NextResponse.json(
      {
        error:
          "This order was cancelled. The late payment has been flagged for manual refund reconciliation and the order was not marked paid.",
      },
      { status: 409 },
    );
  }

  if (outcome === "already_paid") {
    return NextResponse.json({ ok: true, alreadyPaid: true });
  }

  return NextResponse.json({ ok: true });
}
