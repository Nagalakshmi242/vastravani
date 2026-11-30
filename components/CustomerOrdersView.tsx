"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { cancelCustomerOrderAction } from "@/app/orders/actions";
import { EmptyState } from "@/components/EmptyState";
import { ErrorState } from "@/components/ErrorState";
import { RazorpaySandboxPayButton } from "@/components/RazorpaySandboxPayButton";
import { SecondaryButton } from "@/components/SecondaryButton";
import { formatINR } from "@/lib/format";
import { useTranslation } from "@/lib/i18n";
import type { OrderWithDetails } from "@/lib/orders/queries";
import { canCustomerCancelOrder, canCustomerPayOrder } from "@/lib/orders/validation";

type CustomerOrdersViewProps = {
  orders: OrderWithDetails[];
  customerName: string | null;
  customerEmail: string | null;
  migrationMissing: boolean;
  loadError: string | null;
  singleOrderMode?: boolean;
};

export function CustomerOrdersView({
  orders,
  customerName,
  customerEmail,
  migrationMissing,
  loadError,
  singleOrderMode = false,
}: CustomerOrdersViewProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null,
  );

  function onCancelOrder(orderId: string) {
    setFeedback(null);
    startTransition(async () => {
      const res = await cancelCustomerOrderAction(orderId);
      if (!res.ok) {
        setFeedback({ type: "error", text: res.error });
        return;
      }
      setFeedback({ type: "success", text: t("orders.cancelledSuccess", "Order cancelled.") });
      router.refresh();
    });
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-semibold text-charcoal">
            {singleOrderMode
              ? t("orders.detailsTitle", "Order details")
              : t("orders.title", "Your orders")}
          </h1>
          <p className="mt-1 text-sm text-charcoal/70">
            {t("orders.subtitle", "Track order progress, sandbox payment status, and deliveries.")}
          </p>
        </div>
        <div className="flex gap-2">
          {singleOrderMode ? (
            <SecondaryButton href="/orders">{t("orders.allOrders", "All orders")}</SecondaryButton>
          ) : null}
          <SecondaryButton href="/shop">{t("common.shop")}</SecondaryButton>
        </div>
      </div>

      {migrationMissing ? (
        <div role="status" className="mt-6 rounded-xl border border-taupe bg-beige/30 p-4 text-sm text-charcoal">
          {t(
            "orders.migrationMissing",
            "The orders database migration (0003_stage8_stage9_orders.sql) has not been applied to VoiceWeaver-staging yet.",
          )}
        </div>
      ) : null}

      {loadError ? (
        <div className="mt-6">
          <ErrorState body={loadError} />
        </div>
      ) : null}

      {feedback ? (
        <p
          role={feedback.type === "error" ? "alert" : "status"}
          className={
            "mt-4 rounded-lg border p-3 text-sm " +
            (feedback.type === "error"
              ? "border-burgundy/40 bg-burgundy/5 text-charcoal"
              : "border-taupe bg-beige/40 text-charcoal")
          }
        >
          {feedback.text}
        </p>
      ) : null}

      {!migrationMissing && !loadError && orders.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title={t("orders.emptyTitle", "No orders yet")}
            body={t("orders.emptyBody", "Orders you place from your cart will appear here.")}
          />
        </div>
      ) : (
        <div className="mt-6 space-y-6">
          {orders.map((order) => {
            const canPay = canCustomerPayOrder(order.order_status, order.payment_status);
            const canCancel = canCustomerCancelOrder(order.order_status, order.payment_status);
            return (
              <article
                key={order.id}
                className="rounded-xl border border-taupe/40 bg-warm-white p-5 shadow-sm"
              >
                <div className="flex flex-col gap-3 border-b border-taupe/30 pb-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/orders/${order.id}`}
                        className="text-lg font-semibold text-charcoal hover:text-burgundy"
                      >
                        {order.order_number}
                      </Link>
                      <span className="rounded bg-beige px-2 py-0.5 text-xs font-medium text-charcoal">
                        {t(`orderStatus.${order.order_status}`, order.order_status)}
                      </span>
                      <span className="rounded border border-taupe px-2 py-0.5 text-xs font-medium text-charcoal">
                        {t("orders.paymentLabel", "Payment")}:{" "}
                        {t(`paymentStatus.${order.payment_status}`, order.payment_status)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-charcoal/70">
                      {new Date(order.created_at).toLocaleString("en-IN")}
                    </p>
                  </div>
                  <p className="text-xl font-semibold text-charcoal">
                    {formatINR(order.total_paise)}
                  </p>
                </div>

                <ul className="mt-3 divide-y divide-taupe/20">
                  {order.items.map((item) => (
                    <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                      <div>
                        <p className="font-medium text-charcoal">{item.product_name}</p>
                        <p className="text-xs text-charcoal/70">
                          {formatINR(item.unit_price_paise)} × {item.quantity} ·{" "}
                          {t("orders.itemStatusLabel", "Fulfilment")}:{" "}
                          {t(`orderStatus.${item.fulfilment_status}`, item.fulfilment_status)}
                        </p>
                      </div>
                      <span className="font-medium text-charcoal">
                        {formatINR(item.line_total_paise)}
                      </span>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 rounded-lg bg-beige/20 p-3 text-xs text-charcoal/80">
                  <p className="font-semibold text-charcoal">
                    {t("orders.shippingTo", "Delivery address")}:
                  </p>
                  <p>
                    {order.shipping_recipient_name ? `${order.shipping_recipient_name}, ` : ""}
                    {order.shipping_address_line}, {order.shipping_city}, {order.shipping_state} —{" "}
                    {order.shipping_postal_code}, {order.shipping_country}
                  </p>
                  {order.notes ? (
                    <p className="mt-1">
                      {t("orders.noteLabel", "Note")}: {order.notes}
                    </p>
                  ) : null}
                </div>

                {(canPay || canCancel) ? (
                  <div className="mt-4 flex flex-wrap items-start gap-3">
                    {canPay ? (
                      <RazorpaySandboxPayButton
                        orderId={order.id}
                        orderNumber={order.order_number}
                        amountPaise={order.total_paise}
                        customerName={customerName}
                        customerEmail={customerEmail}
                      />
                    ) : null}

                    {canCancel ? (
                      <button
                        type="button"
                        onClick={() => onCancelOrder(order.id)}
                        disabled={isPending}
                        className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-burgundy/50 px-4 py-2 text-sm font-medium text-burgundy hover:bg-burgundy hover:text-warm-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-burgundy disabled:opacity-50"
                      >
                        {t("orders.cancelOrder", "Cancel order")}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
