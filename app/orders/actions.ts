"use server";

import { revalidatePath } from "next/cache";

import type { ActionResult } from "@/app/customer/actions";
import { isUuid } from "@/lib/catalogue/validation";
import {
  isOrderStatus,
  isPaymentStatus,
  validateCheckoutRequest,
} from "@/lib/orders/validation";
import { requireRole } from "@/lib/supabase/auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type CreateOrderResult =
  | { ok: true; orderId: string }
  | { ok: false; error: string };

function mapOrderDbError(message: string | undefined, fallback: string): string {
  if (!message) return fallback;
  const lower = message.toLowerCase();
  if (lower.includes("does not exist") || lower.includes("could not find the function")) {
    return "Orders migration (0003_stage8_stage9_orders.sql) has not been applied to staging yet.";
  }
  if (lower.includes("no longer available")) {
    return "One or more selected products are no longer available.";
  }
  if (lower.includes("delivery address not found")) {
    return "Selected delivery address was not found.";
  }
  if (lower.includes("only customer accounts")) {
    return "Only customer accounts can place orders.";
  }
  if (lower.includes("can no longer be cancelled")) {
    return "This order can no longer be cancelled directly.";
  }
  if (lower.includes("only paid active orders")) {
    return "Only paid active orders can be moved to fulfilment.";
  }
  if (lower.includes("invalid status transition")) {
    return "Invalid fulfilment status transition for this item.";
  }
  if (lower.includes("cannot be manually forced to paid")) {
    return "Orders cannot be marked paid without verified gateway settlement.";
  }
  if (lower.includes("unpaid orders cannot be moved")) {
    return "Unpaid orders cannot be moved to fulfilment status.";
  }
  return fallback;
}

export async function createCustomerOrderAction(input: {
  addressId: string;
  idempotencyKey: string;
  notes: string;
  items: unknown;
}): Promise<CreateOrderResult> {
  await requireRole(["customer"], "/checkout");
  const validated = validateCheckoutRequest(input);
  if (!validated.ok) return { ok: false, error: validated.error };

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.rpc("create_customer_order", {
    p_address_id: validated.data.addressId,
    p_items: validated.data.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),
    p_idempotency_key: validated.data.idempotencyKey,
    p_notes: validated.data.notes,
  });

  if (error || typeof data !== "string" || !isUuid(data)) {
    return {
      ok: false,
      error: mapOrderDbError(error?.message, "Could not create order. Please review your cart and address."),
    };
  }

  revalidatePath("/orders");
  revalidatePath("/weaver");
  revalidatePath("/admin");
  return { ok: true, orderId: data };
}

export async function cancelCustomerOrderAction(orderId: string): Promise<ActionResult> {
  await requireRole(["customer"], "/orders");
  if (!isUuid(orderId)) return { ok: false, error: "Invalid order ID." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("customer_cancel_order", {
    p_order_id: orderId,
  });

  if (error) {
    return {
      ok: false,
      error: mapOrderDbError(error.message, "Could not cancel this order."),
    };
  }

  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/weaver");
  revalidatePath("/admin");
  return { ok: true };
}

export async function weaverUpdateFulfilmentAction(
  orderItemId: string,
  nextStatus: string,
): Promise<ActionResult> {
  await requireRole(["weaver"], "/weaver");
  if (!isUuid(orderItemId)) return { ok: false, error: "Invalid order item ID." };

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("weaver_update_order_item_status", {
    p_order_item_id: orderItemId,
    p_next_status: nextStatus,
  });

  if (error) {
    return {
      ok: false,
      error: mapOrderDbError(error.message, "Could not update order fulfilment status."),
    };
  }

  revalidatePath("/weaver");
  revalidatePath("/orders");
  revalidatePath("/admin");
  return { ok: true };
}

export async function adminUpdateOrderAction(
  orderId: string,
  nextOrderStatus: string,
  nextPaymentStatus: string | null,
): Promise<ActionResult> {
  await requireRole(["admin"], "/admin");
  if (!isUuid(orderId)) return { ok: false, error: "Invalid order ID." };
  if (!isOrderStatus(nextOrderStatus)) return { ok: false, error: "Invalid order status." };
  if (nextPaymentStatus !== null && !isPaymentStatus(nextPaymentStatus)) {
    return { ok: false, error: "Invalid payment status." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.rpc("admin_update_order_status", {
    p_order_id: orderId,
    p_next_order_status: nextOrderStatus,
    p_next_payment_status: nextPaymentStatus,
  });

  if (error) {
    return {
      ok: false,
      error: mapOrderDbError(error.message, "Could not update order status."),
    };
  }

  revalidatePath("/admin");
  revalidatePath("/orders");
  revalidatePath(`/orders/${orderId}`);
  revalidatePath("/weaver");
  return { ok: true };
}
