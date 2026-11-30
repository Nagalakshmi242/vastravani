import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/catalogue/validation";
import { canCustomerPayOrder } from "@/lib/orders/validation";
import { createRazorpaySandboxOrder, getRazorpaySandboxConfig } from "@/lib/payments/razorpay";
import { checkRateLimit, getClientRateLimitIdentifier } from "@/lib/security/rateLimit";
import { getCurrentAuth } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createServiceRoleSupabaseClient, isServiceRoleConfigured } from "@/lib/supabase/service";
import type { Order } from "@/lib/supabase/types";

const REUSABLE_TX_MAX_AGE_MS = 30 * 60 * 1000;

export async function POST(request: NextRequest) {
  const ip = getClientRateLimitIdentifier(request.headers);
  const rl = checkRateLimit({ key: `rzp-order:${ip}`, limit: 20, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many payment initialization requests. Please wait." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const auth = await getCurrentAuth();
  if (!auth || auth.profile?.role !== "customer") {
    return NextResponse.json({ error: "Customer authentication required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const orderId =
    body && typeof body === "object" && "orderId" in body && typeof body.orderId === "string"
      ? body.orderId.trim()
      : "";
  if (!isUuid(orderId)) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 });
  }

  const supabase = await createServerSupabaseClient();
  const { data: orderData, error: orderErr } = await supabase
    .from("orders")
    .select("id, order_number, customer_id, total_paise, currency, order_status, payment_status")
    .eq("id", orderId)
    .eq("customer_id", auth.user.id)
    .maybeSingle();

  if (orderErr || !orderData) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const order = orderData as Pick<
    Order,
    "id" | "order_number" | "customer_id" | "total_paise" | "currency" | "order_status" | "payment_status"
  >;

  if (!canCustomerPayOrder(order.order_status, order.payment_status)) {
    return NextResponse.json(
      { error: "This order is not awaiting payment." },
      { status: 409 },
    );
  }

  const rzpConfig = getRazorpaySandboxConfig();
  if (!rzpConfig.configured || !rzpConfig.keyId || !isServiceRoleConfigured()) {
    return NextResponse.json({
      sandboxConfigured: false,
      message:
        rzpConfig.reasonIfUnconfigured ??
        "Server-side SUPABASE_SERVICE_ROLE_KEY is required to record verified sandbox payment transactions.",
      requiredEnvVars: [
        "RAZORPAY_KEY_ID",
        "RAZORPAY_KEY_SECRET",
        "RAZORPAY_WEBHOOK_SECRET",
        "SUPABASE_SERVICE_ROLE_KEY",
      ],
    });
  }

  const serviceClient = createServiceRoleSupabaseClient();

  // Reuse an active, non-expired 'created' transaction for the exact same order & amount.
  const { data: existingCreated } = await serviceClient
    .from("payment_transactions")
    .select("id, provider_order_id, amount_paise, currency, created_at")
    .eq("order_id", order.id)
    .eq("provider", "razorpay_sandbox")
    .eq("status", "created")
    .maybeSingle();

  if (existingCreated && existingCreated.provider_order_id) {
    const ageMs = Date.now() - new Date(existingCreated.created_at).getTime();
    if (
      existingCreated.amount_paise === order.total_paise &&
      Number.isFinite(ageMs) &&
      ageMs >= 0 &&
      ageMs < REUSABLE_TX_MAX_AGE_MS
    ) {
      return NextResponse.json({
        sandboxConfigured: true,
        keyId: rzpConfig.keyId,
        razorpayOrderId: existingCreated.provider_order_id,
        amountPaise: existingCreated.amount_paise,
        currency: existingCreated.currency,
        orderNumber: order.order_number,
        reused: true,
      });
    }

    // Expire stale or mismatched 'created' row before creating a fresh Razorpay order.
    await serviceClient
      .from("payment_transactions")
      .update({ status: "cancelled", failure_reason: "Superseded by newer payment attempt" })
      .eq("id", existingCreated.id)
      .eq("status", "created");
  }

  const created = await createRazorpaySandboxOrder({
    amountPaise: order.total_paise,
    receipt: order.order_number,
    notes: { voiceweave_order_id: order.id },
  });

  if (!created.ok) {
    return NextResponse.json({ error: created.error }, { status: 502 });
  }

  const { error: txErr } = await serviceClient.from("payment_transactions").insert({
    order_id: order.id,
    provider: "razorpay_sandbox",
    provider_order_id: created.razorpayOrderId,
    amount_paise: created.amountPaise,
    currency: "INR",
    status: "created",
  });

  if (txErr) {
    // Handle concurrent initialization race via partial unique index (status = 'created').
    if (txErr.code === "23505") {
      const { data: winningTx } = await serviceClient
        .from("payment_transactions")
        .select("provider_order_id, amount_paise, currency")
        .eq("order_id", order.id)
        .eq("provider", "razorpay_sandbox")
        .eq("status", "created")
        .maybeSingle();

      if (winningTx?.provider_order_id && winningTx.amount_paise === order.total_paise) {
        return NextResponse.json({
          sandboxConfigured: true,
          keyId: rzpConfig.keyId,
          razorpayOrderId: winningTx.provider_order_id,
          amountPaise: winningTx.amount_paise,
          currency: winningTx.currency,
          orderNumber: order.order_number,
          reused: true,
        });
      }
    }

    return NextResponse.json(
      { error: "Could not record sandbox payment transaction." },
      { status: 500 },
    );
  }

  return NextResponse.json({
    sandboxConfigured: true,
    keyId: created.keyId,
    razorpayOrderId: created.razorpayOrderId,
    amountPaise: created.amountPaise,
    currency: created.currency,
    orderNumber: order.order_number,
  });
}
