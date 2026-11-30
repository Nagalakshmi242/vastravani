import type { SupabaseClient } from "@supabase/supabase-js";

import { isUuid } from "@/lib/catalogue/validation";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import type { Order, OrderItem, PaymentTransaction } from "@/lib/supabase/types";

export type OrderWithDetails = Order & {
  items: OrderItem[];
  transactions: PaymentTransaction[];
};

export type WeaverOrderFulfilmentRow = {
  item: OrderItem;
  order: Pick<
    Order,
    | "id"
    | "order_number"
    | "order_status"
    | "payment_status"
    | "shipping_recipient_name"
    | "shipping_address_line"
    | "shipping_city"
    | "shipping_state"
    | "shipping_postal_code"
    | "shipping_country"
    | "notes"
    | "created_at"
  >;
};

export type OrdersQueryResult<T> = {
  migrationMissing: boolean;
  error: string | null;
  data: T;
};

function isMissingOrdersTableError(err: { code?: unknown; message?: unknown } | null): boolean {
  if (!err) return false;
  const code = typeof err.code === "string" ? err.code : "";
  const msg = typeof err.message === "string" ? err.message.toLowerCase() : "";
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    msg.includes("does not exist") ||
    msg.includes("could not find the table")
  );
}

async function hydrateOrdersForViewer(
  supabase: SupabaseClient,
  orders: Order[],
  includeTransactions: boolean,
): Promise<OrderWithDetails[]> {
  if (orders.length === 0) return [];
  const orderIds = orders.map((o) => o.id);

  const [itemsRes, txRes] = await Promise.all([
    supabase
      .from("order_items")
      .select(
        "id, order_id, product_id, weaver_id, product_name, unit_price_paise, quantity, line_total_paise, fulfilment_status, created_at, updated_at",
      )
      .in("order_id", orderIds)
      .order("created_at", { ascending: true }),
    includeTransactions
      ? supabase
          .from("payment_transactions")
          .select(
            "id, order_id, provider, provider_order_id, provider_payment_id, amount_paise, currency, status, failure_reason, verified_via, created_at, updated_at",
          )
          .in("order_id", orderIds)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
  ]);

  const itemsByOrder = new Map<string, OrderItem[]>();
  for (const item of (itemsRes.data as OrderItem[] | null) ?? []) {
    const list = itemsByOrder.get(item.order_id) ?? [];
    list.push(item);
    itemsByOrder.set(item.order_id, list);
  }

  const txByOrder = new Map<string, PaymentTransaction[]>();
  for (const tx of (txRes.data as PaymentTransaction[] | null) ?? []) {
    const list = txByOrder.get(tx.order_id) ?? [];
    list.push(tx);
    txByOrder.set(tx.order_id, list);
  }

  return orders.map((o) => ({
    ...o,
    items: itemsByOrder.get(o.id) ?? [],
    transactions: txByOrder.get(o.id) ?? [],
  }));
}

export async function getCustomerOrders(
  customerId: string,
  limit = 25,
): Promise<OrdersQueryResult<OrderWithDetails[]>> {
  if (!isSupabaseConfigured() || !isUuid(customerId)) {
    return { migrationMissing: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_id, idempotency_key, total_paise, currency, order_status, payment_status, payment_provider, shipping_address_id, shipping_recipient_name, shipping_address_line, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes, paid_at, cancelled_at, created_at, updated_at",
      )
      .eq("customer_id", customerId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      if (isMissingOrdersTableError(error)) {
        return { migrationMissing: true, error: null, data: [] };
      }
      return { migrationMissing: false, error: "Could not load your orders.", data: [] };
    }

    const hydrated = await hydrateOrdersForViewer(supabase, (data as Order[] | null) ?? [], true);
    return { migrationMissing: false, error: null, data: hydrated };
  } catch {
    return { migrationMissing: false, error: "Could not load your orders.", data: [] };
  }
}

export async function getCustomerOrderById(
  customerId: string,
  orderId: string,
): Promise<OrdersQueryResult<OrderWithDetails | null>> {
  if (!isSupabaseConfigured() || !isUuid(customerId) || !isUuid(orderId)) {
    return { migrationMissing: false, error: null, data: null };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_id, idempotency_key, total_paise, currency, order_status, payment_status, payment_provider, shipping_address_id, shipping_recipient_name, shipping_address_line, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes, paid_at, cancelled_at, created_at, updated_at",
      )
      .eq("id", orderId)
      .eq("customer_id", customerId)
      .maybeSingle();

    if (error) {
      if (isMissingOrdersTableError(error)) {
        return { migrationMissing: true, error: null, data: null };
      }
      return { migrationMissing: false, error: "Could not load order details.", data: null };
    }

    if (!data) {
      return { migrationMissing: false, error: null, data: null };
    }

    const [hydrated] = await hydrateOrdersForViewer(supabase, [data as Order], true);
    return { migrationMissing: false, error: null, data: hydrated ?? null };
  } catch {
    return { migrationMissing: false, error: "Could not load order details.", data: null };
  }
}

export async function getWeaverOrderFulfilments(
  weaverId: string,
  limit = 40,
): Promise<OrdersQueryResult<WeaverOrderFulfilmentRow[]>> {
  if (!isSupabaseConfigured() || !isUuid(weaverId)) {
    return { migrationMissing: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: itemsData, error: itemsErr } = await supabase
      .from("order_items")
      .select(
        "id, order_id, product_id, weaver_id, product_name, unit_price_paise, quantity, line_total_paise, fulfilment_status, created_at, updated_at",
      )
      .eq("weaver_id", weaverId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (itemsErr) {
      if (isMissingOrdersTableError(itemsErr)) {
        return { migrationMissing: true, error: null, data: [] };
      }
      return { migrationMissing: false, error: "Could not load weaver orders.", data: [] };
    }

    const items = (itemsData as OrderItem[] | null) ?? [];
    if (items.length === 0) {
      return { migrationMissing: false, error: null, data: [] };
    }

    const orderIds = Array.from(new Set(items.map((i) => i.order_id)));
    const { data: ordersData, error: ordersErr } = await supabase
      .from("orders")
      .select(
        "id, order_number, order_status, payment_status, shipping_recipient_name, shipping_address_line, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes, created_at",
      )
      .in("id", orderIds);

    if (ordersErr) {
      return { migrationMissing: false, error: "Could not load weaver order shipping details.", data: [] };
    }

    const orderMap = new Map<string, WeaverOrderFulfilmentRow["order"]>();
    for (const o of (ordersData as WeaverOrderFulfilmentRow["order"][] | null) ?? []) {
      orderMap.set(o.id, o);
    }

    const rows: WeaverOrderFulfilmentRow[] = [];
    for (const item of items) {
      const parent = orderMap.get(item.order_id);
      if (parent) {
        rows.push({ item, order: parent });
      }
    }

    return { migrationMissing: false, error: null, data: rows };
  } catch {
    return { migrationMissing: false, error: "Could not load weaver orders.", data: [] };
  }
}

export async function getAdminOrders(limit = 50): Promise<OrdersQueryResult<OrderWithDetails[]>> {
  if (!isSupabaseConfigured()) {
    return { migrationMissing: false, error: null, data: [] };
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data, error } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_id, idempotency_key, total_paise, currency, order_status, payment_status, payment_provider, shipping_address_id, shipping_recipient_name, shipping_address_line, shipping_city, shipping_state, shipping_postal_code, shipping_country, notes, paid_at, cancelled_at, created_at, updated_at",
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      if (isMissingOrdersTableError(error)) {
        return { migrationMissing: true, error: null, data: [] };
      }
      return { migrationMissing: false, error: "Could not load orders.", data: [] };
    }

    const hydrated = await hydrateOrdersForViewer(supabase, (data as Order[] | null) ?? [], true);
    return { migrationMissing: false, error: null, data: hydrated };
  } catch {
    return { migrationMissing: false, error: "Could not load orders.", data: [] };
  }
}
