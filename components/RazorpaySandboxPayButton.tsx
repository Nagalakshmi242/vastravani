"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { PrimaryButton } from "@/components/PrimaryButton";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";

type RazorpaySandboxPayButtonProps = {
  orderId: string;
  orderNumber: string;
  amountPaise: number;
  customerName?: string | null;
  customerEmail?: string | null;
};

type RazorpayInitResponse =
  | {
      sandboxConfigured: false;
      message: string;
      requiredEnvVars: string[];
    }
  | {
      sandboxConfigured: true;
      keyId: string;
      razorpayOrderId: string;
      amountPaise: number;
      currency: string;
      orderNumber: string;
    };

interface RazorpayInstance {
  on: (event: string, cb: (res: unknown) => void) => void;
  open: () => void;
}

type RazorpayConstructor = new (options: Record<string, unknown>) => RazorpayInstance;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const win = window as unknown as { Razorpay?: RazorpayConstructor };
  if (win.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(true), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export function RazorpaySandboxPayButton({
  orderId,
  orderNumber,
  amountPaise,
  customerName,
  customerEmail,
}: RazorpaySandboxPayButtonProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [missingEnvVars, setMissingEnvVars] = useState<string[] | null>(null);

  async function onStartSandboxPayment() {
    setErrorMessage(null);
    setStatusMessage(null);
    setMissingEnvVars(null);
    setLoading(true);

    try {
      const initRes = await fetch("/api/payments/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });

      const data = (await initRes.json()) as RazorpayInitResponse & { error?: string };
      if (!initRes.ok) {
        setErrorMessage(
          data.error ?? t("payments.initError", "Could not initialize sandbox payment."),
        );
        return;
      }

      if (!data.sandboxConfigured) {
        setStatusMessage(data.message);
        setMissingEnvVars(data.requiredEnvVars);
        return;
      }

      const scriptLoaded = await loadRazorpayCheckoutScript();
      const win = window as unknown as { Razorpay?: RazorpayConstructor };
      if (!scriptLoaded || !win.Razorpay) {
        setErrorMessage(
          t(
            "payments.scriptLoadError",
            "Could not load Razorpay sandbox checkout script. Check your network connection.",
          ),
        );
        return;
      }

      const rzp = new win.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: data.currency,
        name: "VoiceWeave (Sandbox)",
        description: `Order ${orderNumber} — Test Mode only`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: customerName ?? undefined,
          email: customerEmail ?? undefined,
        },
        theme: { color: "#722f37" },
        modal: {
          ondismiss: () => {
            setStatusMessage(
              t(
                "payments.cancelledByUser",
                "Payment window closed. Your order remains saved as Payment Pending.",
              ),
            );
          },
        },
        handler: async (response: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          setStatusMessage(t("payments.verifying", "Verifying payment signature…"));
          const verifyRes = await fetch("/api/payments/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              orderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            }),
          });
          const verifyData = (await verifyRes.json()) as { ok?: boolean; error?: string };
          if (!verifyRes.ok || !verifyData.ok) {
            setErrorMessage(
              verifyData.error ??
                t("payments.verifyFailed", "Payment signature verification failed."),
            );
            setStatusMessage(null);
            return;
          }
          setStatusMessage(t("payments.verifiedSuccess", "Sandbox payment verified and confirmed!"));
          router.refresh();
        },
      });

      rzp.on("payment.failed", () => {
        setErrorMessage(
          t(
            "payments.failedMessage",
            "Sandbox payment did not succeed. You can retry payment or cancel the order.",
          ),
        );
      });

      rzp.open();
    } catch {
      setErrorMessage(t("payments.initError", "Could not initialize sandbox payment."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-2">
      <PrimaryButton onClick={onStartSandboxPayment} disabled={loading}>
        {loading
          ? t("payments.starting", "Starting sandbox checkout…")
          : `${t("payments.paySandbox", "Pay in Razorpay Sandbox")} (${formatINR(amountPaise)})`}
      </PrimaryButton>

      {statusMessage ? (
        <div
          role="status"
          className="rounded-lg border border-taupe/60 bg-beige/30 p-3 text-xs text-charcoal"
        >
          <p>{statusMessage}</p>
          {missingEnvVars && missingEnvVars.length > 0 ? (
            <p className="mt-1 font-mono text-[11px] text-charcoal/80">
              {t("payments.requiredVarsLabel", "Required server env vars:")}{" "}
              {missingEnvVars.join(", ")}
            </p>
          ) : null}
        </div>
      ) : null}

      {errorMessage ? (
        <p
          role="alert"
          className="rounded-lg border border-burgundy/40 bg-burgundy/5 p-3 text-xs text-charcoal"
        >
          {errorMessage}
        </p>
      ) : null}
    </div>
  );
}
