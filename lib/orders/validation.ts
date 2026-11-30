import { isUuid } from "@/lib/catalogue/validation";
import { MAX_CART_LINE_QTY, MAX_CART_LINES, sanitizeQuantity, type CartItemEntry } from "@/lib/orders/cart";
import type { FulfilmentStatus, OrderStatus, PaymentStatus } from "@/lib/supabase/types";

export const ORDER_STATUSES: OrderStatus[] = [
  "pending",
  "payment_pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export const PAYMENT_STATUSES: PaymentStatus[] = [
  "payment_pending",
  "paid",
  "failed",
  "cancelled",
  "refund_pending",
  "refunded",
];

export const FULFILMENT_STATUSES: FulfilmentStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export function isPaymentStatus(value: string): value is PaymentStatus {
  return (PAYMENT_STATUSES as readonly string[]).includes(value);
}

export function canCustomerCancelOrder(orderStatus: OrderStatus, paymentStatus: PaymentStatus): boolean {
  return (
    (orderStatus === "pending" || orderStatus === "payment_pending") &&
    (paymentStatus === "payment_pending" || paymentStatus === "failed" || paymentStatus === "cancelled")
  );
}

export function canCustomerPayOrder(orderStatus: OrderStatus, paymentStatus: PaymentStatus): boolean {
  return (
    orderStatus !== "cancelled" &&
    (paymentStatus === "payment_pending" || paymentStatus === "failed")
  );
}

export function getAllowedWeaverNextStatuses(current: FulfilmentStatus): FulfilmentStatus[] {
  switch (current) {
    case "pending":
      return ["confirmed", "processing"];
    case "confirmed":
      return ["processing", "shipped"];
    case "processing":
      return ["shipped"];
    case "shipped":
      return ["delivered"];
    default:
      return [];
  }
}

export function validateCheckoutRequest(input: {
  addressId: string;
  idempotencyKey: string;
  notes: string;
  items: unknown;
}):
  | {
      ok: true;
      data: {
        addressId: string;
        idempotencyKey: string;
        notes: string | null;
        items: CartItemEntry[];
      };
    }
  | { ok: false; error: string } {
  const addressId = input.addressId.trim();
  if (!isUuid(addressId)) {
    return { ok: false, error: "Please select a valid delivery address." };
  }

  const idempotencyKey = input.idempotencyKey.trim();
  if (idempotencyKey.length < 8 || idempotencyKey.length > 120) {
    return { ok: false, error: "Invalid checkout request key. Please refresh and try again." };
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    return { ok: false, error: "Your cart is empty." };
  }
  if (input.items.length > MAX_CART_LINES) {
    return { ok: false, error: `Maximum ${MAX_CART_LINES} items per order.` };
  }

  const aggregated = new Map<string, number>();
  for (const raw of input.items) {
    if (!raw || typeof raw !== "object") {
      return { ok: false, error: "Invalid cart item." };
    }
    const pid = "productId" in raw && typeof raw.productId === "string" ? raw.productId.trim() : "";
    const qty = "quantity" in raw ? sanitizeQuantity(raw.quantity) : null;
    if (!isUuid(pid) || qty === null) {
      return { ok: false, error: `Each item must have a valid product and quantity (1–${MAX_CART_LINE_QTY}).` };
    }
    const nextQty = (aggregated.get(pid) ?? 0) + qty;
    if (nextQty > MAX_CART_LINE_QTY) {
      return { ok: false, error: `Quantity for a single product cannot exceed ${MAX_CART_LINE_QTY}.` };
    }
    aggregated.set(pid, nextQty);
  }

  const notes = input.notes.trim().slice(0, 500);
  return {
    ok: true,
    data: {
      addressId,
      idempotencyKey,
      notes: notes || null,
      items: Array.from(aggregated.entries()).map(([productId, quantity]) => ({ productId, quantity })),
    },
  };
}

export function computeServerOrderTotals(
  requestedItems: CartItemEntry[],
  catalogueProducts: Array<{
    id: string;
    name: string;
    price: number;
    availability_status: string;
    weaverVerified: boolean;
  }>,
):
  | {
      ok: true;
      totalPaise: number;
      lines: Array<{ productId: string; name: string; unitPricePaise: number; quantity: number; lineTotalPaise: number }>;
    }
  | { ok: false; error: string } {
  const byId = new Map(catalogueProducts.map((p) => [p.id, p]));
  const lines: Array<{
    productId: string;
    name: string;
    unitPricePaise: number;
    quantity: number;
    lineTotalPaise: number;
  }> = [];

  let totalPaise = 0;
  for (const item of requestedItems) {
    const product = byId.get(item.productId);
    if (!product || product.availability_status !== "active" || !product.weaverVerified) {
      return {
        ok: false,
        error: "One or more products in your cart are no longer available.",
      };
    }
    if (!Number.isInteger(product.price) || product.price < 0) {
      return { ok: false, error: "Invalid product price in catalogue." };
    }
    const lineTotalPaise = product.price * item.quantity;
    totalPaise += lineTotalPaise;
    lines.push({
      productId: product.id,
      name: product.name,
      unitPricePaise: product.price,
      quantity: item.quantity,
      lineTotalPaise,
    });
  }

  if (lines.length === 0 || totalPaise <= 0) {
    return { ok: false, error: "Order total must be greater than zero." };
  }

  return { ok: true, totalPaise, lines };
}
