import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { NextRequest } from "next/server";

import { POST as webhookPost } from "@/app/api/webhooks/razorpay/route";

import {
  parseCartStorage,
  removeCartEntry,
  sanitizeQuantity,
  updateCartEntryQuantity,
  upsertCartEntry,
} from "@/lib/orders/cart";
import {
  canCustomerCancelOrder,
  canCustomerPayOrder,
  computeServerOrderTotals,
  getAllowedWeaverNextStatuses,
  validateCheckoutRequest,
} from "@/lib/orders/validation";
import {
  computeHmacSha256Hex,
  getRazorpaySandboxConfig,
  verifyRazorpayCheckoutSignature,
  verifyRazorpayWebhookSignature,
} from "@/lib/payments/razorpay";
import { checkRateLimit } from "@/lib/security/rateLimit";

const PROD_A = "11111111-1111-4111-8111-111111111111";
const PROD_B = "22222222-2222-4222-8222-222222222222";
const ADDR_1 = "33333333-3333-4333-8333-333333333333";

test("Stage 9 cart quantity validation, add, update, remove, and storage parsing", () => {
  assert.equal(sanitizeQuantity(0), null);
  assert.equal(sanitizeQuantity(-1), null);
  assert.equal(sanitizeQuantity(1.5), null);
  assert.equal(sanitizeQuantity(21), null);
  assert.equal(sanitizeQuantity(5), 5);

  const added = upsertCartEntry([], PROD_A, 2);
  assert.equal(added.ok, true);
  if (!added.ok) return;

  const updated = updateCartEntryQuantity(added.items, PROD_A, 4);
  assert.equal(updated.ok, true);
  if (!updated.ok) return;
  assert.equal(updated.items[0]?.quantity, 4);

  const invalidUpd = updateCartEntryQuantity(updated.items, PROD_A, 99);
  assert.equal(invalidUpd.ok, false);

  const removed = removeCartEntry(updated.items, PROD_A);
  assert.equal(removed.length, 0);

  const parsed = parseCartStorage(
    JSON.stringify([
      { productId: PROD_A, quantity: 2 },
      { productId: "bad-id", quantity: 3 },
      { productId: PROD_B, quantity: 99 },
    ]),
  );
  assert.deepEqual(parsed, [{ productId: PROD_A, quantity: 2 }]);
});

test("Stage 9 checkout validation and server-side total calculation ignore browser prices", () => {
  const valid = validateCheckoutRequest({
    addressId: ADDR_1,
    idempotencyKey: "checkout-key-123456",
    notes: "Call on arrival",
    items: [
      { productId: PROD_A, quantity: 2 },
      { productId: PROD_A, quantity: 1 },
    ],
  });
  assert.equal(valid.ok, true);
  if (!valid.ok) return;
  assert.deepEqual(valid.data.items, [{ productId: PROD_A, quantity: 3 }]);

  const totals = computeServerOrderTotals(valid.data.items, [
    {
      id: PROD_A,
      name: "Silk Saree",
      price: 250000,
      availability_status: "active",
      weaverVerified: true,
    },
  ]);
  assert.equal(totals.ok, true);
  if (totals.ok) {
    assert.equal(totals.totalPaise, 750000);
  }

  const unavailable = computeServerOrderTotals([{ productId: PROD_A, quantity: 1 }], [
    {
      id: PROD_A,
      name: "Draft Saree",
      price: 250000,
      availability_status: "draft",
      weaverVerified: true,
    },
  ]);
  assert.equal(unavailable.ok, false);
});

test("Stage 9 order lifecycle, cancellation, and weaver fulfilment transitions", () => {
  assert.equal(canCustomerCancelOrder("payment_pending", "payment_pending"), true);
  assert.equal(canCustomerCancelOrder("confirmed", "paid"), false);
  assert.equal(canCustomerPayOrder("payment_pending", "payment_pending"), true);
  assert.equal(canCustomerPayOrder("confirmed", "paid"), false);
  assert.equal(canCustomerPayOrder("cancelled", "cancelled"), false);

  assert.deepEqual(getAllowedWeaverNextStatuses("confirmed"), ["processing", "shipped"]);
  assert.deepEqual(getAllowedWeaverNextStatuses("processing"), ["shipped"]);
  assert.deepEqual(getAllowedWeaverNextStatuses("shipped"), ["delivered"]);
  assert.deepEqual(getAllowedWeaverNextStatuses("delivered"), []);
});

test("Stage 9 Razorpay sandbox rejects live keys and verifies HMAC signatures safely", () => {
  const prevKey = process.env.RAZORPAY_KEY_ID;
  const prevSec = process.env.RAZORPAY_KEY_SECRET;
  try {
    process.env.RAZORPAY_KEY_ID = "rzp_live_forbidden";
    process.env.RAZORPAY_KEY_SECRET = "dummy_secret";
    const liveCheck = getRazorpaySandboxConfig();
    assert.equal(liveCheck.configured, false);

    process.env.RAZORPAY_KEY_ID = "rzp_test_allowed";
    const testCheck = getRazorpaySandboxConfig();
    assert.equal(testCheck.configured, true);
  } finally {
    if (prevKey === undefined) delete process.env.RAZORPAY_KEY_ID;
    else process.env.RAZORPAY_KEY_ID = prevKey;
    if (prevSec === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevSec;
  }

  const secret = "test_webhook_and_checkout_secret";
  const rzpOrderId = "order_test_123";
  const rzpPaymentId = "pay_test_456";
  const validSig = computeHmacSha256Hex(`${rzpOrderId}|${rzpPaymentId}`, secret);

  assert.equal(
    verifyRazorpayCheckoutSignature({
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: validSig,
      keySecret: secret,
    }),
    true,
  );
  assert.equal(
    verifyRazorpayCheckoutSignature({
      razorpayOrderId: rzpOrderId,
      razorpayPaymentId: rzpPaymentId,
      razorpaySignature: "deadbeef",
      keySecret: secret,
    }),
    false,
  );

  const rawBody = JSON.stringify({ event: "payment.captured", payload: {} });
  const webhookSig = computeHmacSha256Hex(rawBody, secret);
  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody, signature: webhookSig, webhookSecret: secret }),
    true,
  );
  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody: rawBody + " ", signature: webhookSig, webhookSecret: secret }),
    false,
  );
});

test("Stage 10 rate limiter enforces per-window limit and resets after window", () => {
  const t0 = 1_700_000_000_000;
  const key = `test-rl-${Math.random()}`;
  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, now: t0 }).allowed, true);
  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, now: t0 + 100 }).allowed, true);
  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, now: t0 + 200 }).allowed, false);
  assert.equal(checkRateLimit({ key, limit: 2, windowMs: 1000, now: t0 + 1001 }).allowed, true);
});

test("Stage 9 audit fixes: SQL migration enforces advisory lock, pre-cast JSON validation, weaver privacy, and service_role settlement RPCs", () => {
  const sql = fs.readFileSync(
    path.join(process.cwd(), "supabase", "migrations", "0003_stage8_stage9_orders.sql"),
    "utf8",
  );

  // Fix 2: Concurrent order idempotency keyed on (v_user_id, v_clean_key)
  assert.match(sql, /pg_advisory_xact_lock\(hashtext\(v_user_id::text\),\s*hashtext\(v_clean_key\)\)/);
  assert.match(sql, /UNIQUE \(customer_id,\s*idempotency_key\)/);

  // Fix 5: Pre-cast JSON validation for product_id UUID and integer quantity
  assert.match(sql, /v_raw_pid\s*!~\*\s*'\^\[0-9a-f\]\{8\}-/);
  assert.match(sql, /jsonb_typeof\(v_elem -> 'quantity'\)\s*<>\s*'number'/);
  assert.match(sql, /v_raw_qty\s*!~\s*'\^\[0-9\]\{1,2\}\$'/);

  // Fix 4: Weaver parent order visibility restricted to paid/refund states
  assert.match(sql, /o\.payment_status IN \('paid',\s*'refund_pending',\s*'refunded'\)/);
  assert.match(sql, /public\.is_weaver_owner\(oi\.weaver_id\)/);

  // Fix 1: Atomic settlement RPCs restricted to service_role only & late cancelled-order protection
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.settle_razorpay_payment_paid/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.settle_razorpay_payment_failed/);
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.settle_razorpay_refund_processed/);
  assert.match(sql, /RETURN 'cancelled_order_late_payment'/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.settle_razorpay_payment_paid.*TO service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.settle_razorpay_payment_failed.*TO service_role/);
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.settle_razorpay_refund_processed.*TO service_role/);

  // Fix 6: Partial unique index preventing duplicate active 'created' transactions per order
  assert.match(sql, /CREATE UNIQUE INDEX IF NOT EXISTS payment_transactions_one_created_per_order_idx/);
});

test("Stage 9 audit fixes: checkout validation rejects malformed product UUIDs and invalid quantities", () => {
  const badUuid = validateCheckoutRequest({
    addressId: ADDR_1,
    idempotencyKey: "valid-key-1234",
    notes: "",
    items: [{ productId: "not-a-uuid", quantity: 1 }],
  });
  assert.equal(badUuid.ok, false);

  for (const badQty of [0, -2, 1.5, 21, null, "2"]) {
    const bad = validateCheckoutRequest({
      addressId: ADDR_1,
      idempotencyKey: "valid-key-1234",
      notes: "",
      items: [{ productId: PROD_A, quantity: badQty }],
    });
    assert.equal(bad.ok, false);
  }
});

test("Stage 9 audit fixes: verify, order, and webhook routes use atomic RPCs, reuse created tx, and validate refund payloads", async () => {
  const verifySrc = fs.readFileSync(
    path.join(process.cwd(), "app", "api", "payments", "razorpay", "verify", "route.ts"),
    "utf8",
  );
  const orderSrc = fs.readFileSync(
    path.join(process.cwd(), "app", "api", "payments", "razorpay", "order", "route.ts"),
    "utf8",
  );
  const webhookSrc = fs.readFileSync(
    path.join(process.cwd(), "app", "api", "webhooks", "razorpay", "route.ts"),
    "utf8",
  );

  assert.match(verifySrc, /settle_razorpay_payment_paid/);
  assert.match(verifySrc, /cancelled_order_late_payment/);
  assert.match(orderSrc, /REUSABLE_TX_MAX_AGE_MS/);
  assert.match(orderSrc, /reused:\s*true/);
  assert.match(webhookSrc, /extractEntity\(payload,\s*"refund"\)/);
  assert.match(webhookSrc, /settle_razorpay_refund_processed/);
  assert.match(webhookSrc, /rollbackDedupAndRespond/);

  // Runtime handler checks for invalid signature and invalid refund.processed payload
  const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const prevPub = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const prevSrv = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const prevWh = process.env.RAZORPAY_WEBHOOK_SECRET;

  try {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://stagingdemo.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test_service_role_key";
    process.env.RAZORPAY_WEBHOOK_SECRET = "test_webhook_secret";

    const invalidSigReq = new NextRequest("http://localhost/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": "deadbeef",
        "x-forwarded-for": "10.0.0.1",
      },
      body: JSON.stringify({ event: "payment.captured" }),
    });
    const invalidSigRes = await webhookPost(invalidSigReq);
    assert.equal(invalidSigRes.status, 401);

    const invalidRefundPayload = JSON.stringify({
      event: "refund.processed",
      payload: { refund: { entity: { status: "created", payment_id: "" } } },
    });
    const validRefundSig = computeHmacSha256Hex(invalidRefundPayload, "test_webhook_secret");
    const invalidRefundReq = new NextRequest("http://localhost/api/webhooks/razorpay", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-razorpay-signature": validRefundSig,
        "x-forwarded-for": "10.0.0.2",
      },
      body: invalidRefundPayload,
    });
    const invalidRefundRes = await webhookPost(invalidRefundReq);
    assert.equal(invalidRefundRes.status, 400);
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
    if (prevPub === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevPub;
    if (prevSrv === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = prevSrv;
    if (prevWh === undefined) delete process.env.RAZORPAY_WEBHOOK_SECRET;
    else process.env.RAZORPAY_WEBHOOK_SECRET = prevWh;
  }
});
