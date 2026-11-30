import { NextResponse, type NextRequest } from "next/server";

import { getRazorpayWebhookSecret, verifyRazorpayWebhookSignature } from "@/lib/payments/razorpay";
import { checkRateLimit, getClientRateLimitIdentifier } from "@/lib/security/rateLimit";
import { createServiceRoleSupabaseClient, isServiceRoleConfigured } from "@/lib/supabase/service";

function extractEntity(
  payload: Record<string, unknown>,
  key: "payment" | "refund",
): Record<string, unknown> | null {
  const inner = payload.payload;
  if (!inner || typeof inner !== "object") return null;
  const container = (inner as Record<string, unknown>)[key];
  if (!container || typeof container !== "object") return null;
  const entity = (container as Record<string, unknown>).entity;
  if (!entity || typeof entity !== "object") return null;
  return entity as Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  const ip = getClientRateLimitIdentifier(request.headers);
  const rl = checkRateLimit({ key: `rzp-webhook:${ip}`, limit: 120, windowMs: 60_000 });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const webhookSecret = getRazorpayWebhookSecret();
  if (!webhookSecret || !isServiceRoleConfigured()) {
    return NextResponse.json(
      { error: "Webhook verification not configured on server." },
      { status: 503 },
    );
  }

  const signature = request.headers.get("x-razorpay-signature")?.trim() ?? "";
  if (!signature) {
    return NextResponse.json({ error: "Missing webhook signature." }, { status: 400 });
  }

  const rawBody = await request.text();
  if (!verifyRazorpayWebhookSignature({ rawBody, signature, webhookSecret })) {
    return NextResponse.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(rawBody) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Malformed webhook JSON object." }, { status: 400 });
    }
    payload = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Malformed JSON body." }, { status: 400 });
  }

  const eventType = typeof payload.event === "string" ? payload.event.trim() : "";
  if (!eventType) {
    return NextResponse.json({ error: "Missing webhook event type." }, { status: 400 });
  }

  const paymentEntity = extractEntity(payload, "payment");
  const refundEntity = extractEntity(payload, "refund");

  const providerOrderId =
    paymentEntity && typeof paymentEntity.order_id === "string" ? paymentEntity.order_id.trim() : null;
  const providerPaymentId =
    (paymentEntity && typeof paymentEntity.id === "string" ? paymentEntity.id.trim() : null) ??
    (refundEntity && typeof refundEntity.payment_id === "string" ? refundEntity.payment_id.trim() : null);

  if (eventType === "refund.processed") {
    const refundStatus =
      refundEntity && typeof refundEntity.status === "string" ? refundEntity.status.trim() : "";
    if (!refundEntity || !providerPaymentId || refundStatus !== "processed") {
      return NextResponse.json({ error: "Invalid refund.processed payload." }, { status: 400 });
    }
  }

  const eventIdHeader = request.headers.get("x-razorpay-event-id")?.trim();
  const providerEventId =
    eventIdHeader || `${eventType}:${providerOrderId ?? "none"}:${providerPaymentId ?? "none"}`;

  const serviceClient = createServiceRoleSupabaseClient();

  // Idempotent deduplication by unique provider_event_id.
  const { error: dedupErr } = await serviceClient.from("payment_webhook_events").insert({
    provider: "razorpay_sandbox",
    provider_event_id: providerEventId,
    event_type: eventType,
    provider_order_id: providerOrderId,
    provider_payment_id: providerPaymentId,
  });

  if (dedupErr) {
    if (dedupErr.code === "23505") {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    return NextResponse.json({ error: "Could not record webhook event." }, { status: 500 });
  }

  async function rollbackDedupAndRespond(status: number, message: string) {
    await serviceClient
      .from("payment_webhook_events")
      .delete()
      .eq("provider_event_id", providerEventId);
    return NextResponse.json({ error: message }, { status });
  }

  if (eventType === "payment.captured" || eventType === "order.paid") {
    if (!providerOrderId || !providerPaymentId) {
      return rollbackDedupAndRespond(400, "Missing payment order or payment ID.");
    }
    const capturedAmount =
      paymentEntity && typeof paymentEntity.amount === "number" ? paymentEntity.amount : null;
    if (capturedAmount === null || !Number.isInteger(capturedAmount) || capturedAmount <= 0) {
      return rollbackDedupAndRespond(400, "Missing or invalid captured payment amount.");
    }

    const { data: outcome, error: rpcErr } = await serviceClient.rpc("settle_razorpay_payment_paid", {
      p_order_id: null,
      p_provider_order_id: providerOrderId,
      p_provider_payment_id: providerPaymentId,
      p_amount_paise: capturedAmount,
      p_verified_via: "webhook",
    });

    if (rpcErr) {
      return rollbackDedupAndRespond(500, "Could not settle captured payment.");
    }

    return NextResponse.json({ ok: true, outcome });
  }

  if (eventType === "payment.failed") {
    if (!providerOrderId) {
      return NextResponse.json({ ok: true, ignored: true });
    }
    const reason =
      paymentEntity && typeof paymentEntity.error_description === "string"
        ? paymentEntity.error_description.slice(0, 200)
        : "Payment failed";

    const { data: outcome, error: rpcErr } = await serviceClient.rpc(
      "settle_razorpay_payment_failed",
      {
        p_provider_order_id: providerOrderId,
        p_provider_payment_id: providerPaymentId ?? "",
        p_failure_reason: reason,
      },
    );

    if (rpcErr) {
      return rollbackDedupAndRespond(500, "Could not record failed payment.");
    }

    return NextResponse.json({ ok: true, outcome });
  }

  if (eventType === "refund.processed") {
    const refundAmount =
      refundEntity && typeof refundEntity.amount === "number" && Number.isInteger(refundEntity.amount)
        ? refundEntity.amount
        : null;

    const { data: outcome, error: rpcErr } = await serviceClient.rpc(
      "settle_razorpay_refund_processed",
      {
        p_provider_payment_id: providerPaymentId,
        p_refund_amount_paise: refundAmount,
      },
    );

    if (rpcErr) {
      return rollbackDedupAndRespond(500, "Could not settle refund.");
    }

    return NextResponse.json({ ok: true, outcome });
  }

  return NextResponse.json({ ok: true, ignored: true });
}
