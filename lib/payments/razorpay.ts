import crypto from "node:crypto";

/**
 * Razorpay Sandbox (Test Mode) helper.
 * Strictly server-only for secrets. Only `rzp_test_...` keys are permitted here so live
 * payment credentials cannot accidentally be activated in staging.
 */

export function getRazorpaySandboxConfig(): {
  configured: boolean;
  keyId: string | null;
  reasonIfUnconfigured: string | null;
} {
  if (typeof window !== "undefined") {
    throw new Error("getRazorpaySandboxConfig must never run in browser code.");
  }

  const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";

  if (!keyId || !keySecret) {
    return {
      configured: false,
      keyId: null,
      reasonIfUnconfigured:
        "Razorpay Sandbox is not configured. Set RAZORPAY_KEY_ID (rzp_test_...) and RAZORPAY_KEY_SECRET on the server.",
    };
  }

  if (!keyId.startsWith("rzp_test_")) {
    return {
      configured: false,
      keyId: null,
      reasonIfUnconfigured:
        "Only Razorpay test/sandbox keys (rzp_test_...) are allowed in VoiceWeaver staging.",
    };
  }

  return { configured: true, keyId, reasonIfUnconfigured: null };
}

export function getRazorpayWebhookSecret(): string | null {
  if (typeof window !== "undefined") {
    throw new Error("getRazorpayWebhookSecret must never run in browser code.");
  }
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() ?? "";
  return secret || null;
}

export function computeHmacSha256Hex(payload: string, secret: string): string {
  return crypto.createHmac("sha256", secret).update(payload, "utf8").digest("hex");
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  const cleanA = a.trim().toLowerCase();
  const cleanB = b.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(cleanA) || !/^[0-9a-f]+$/.test(cleanB)) {
    return false;
  }
  if (cleanA.length !== cleanB.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(cleanA, "hex"), Buffer.from(cleanB, "hex"));
}

export function verifyRazorpayCheckoutSignature(options: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  keySecret: string;
}): boolean {
  const payload = `${options.razorpayOrderId}|${options.razorpayPaymentId}`;
  const expected = computeHmacSha256Hex(payload, options.keySecret);
  return timingSafeEqualHex(expected, options.razorpaySignature);
}

export function verifyRazorpayWebhookSignature(options: {
  rawBody: string;
  signature: string;
  webhookSecret: string;
}): boolean {
  const expected = computeHmacSha256Hex(options.rawBody, options.webhookSecret);
  return timingSafeEqualHex(expected, options.signature);
}

export async function createRazorpaySandboxOrder(options: {
  amountPaise: number;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<
  | { ok: true; razorpayOrderId: string; keyId: string; amountPaise: number; currency: string }
  | { ok: false; error: string }
> {
  const cfg = getRazorpaySandboxConfig();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  if (!cfg.configured || !cfg.keyId || !keySecret) {
    return {
      ok: false,
      error: cfg.reasonIfUnconfigured ?? "Razorpay Sandbox is not configured.",
    };
  }

  const authHeader = Buffer.from(`${cfg.keyId}:${keySecret}`).toString("base64");
  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authHeader}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: options.amountPaise,
      currency: "INR",
      receipt: options.receipt.slice(0, 40),
      notes: options.notes ?? {},
    }),
  });

  if (!response.ok) {
    return { ok: false, error: "Could not initialize Razorpay sandbox order." };
  }

  const data = (await response.json()) as { id?: unknown; amount?: unknown; currency?: unknown };
  if (typeof data.id !== "string" || !data.id) {
    return { ok: false, error: "Invalid response from Razorpay sandbox." };
  }

  return {
    ok: true,
    razorpayOrderId: data.id,
    keyId: cfg.keyId,
    amountPaise: typeof data.amount === "number" ? data.amount : options.amountPaise,
    currency: typeof data.currency === "string" ? data.currency : "INR",
  };
}
