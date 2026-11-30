import { isUuid } from "@/lib/catalogue/validation";

export type CartItemEntry = {
  productId: string;
  quantity: number;
};

export const CART_STORAGE_KEY = "voiceweaver.cart.v1";
export const MAX_CART_LINE_QTY = 20;
export const MAX_CART_LINES = 25;

export function sanitizeQuantity(raw: unknown): number | null {
  if (typeof raw !== "number" || !Number.isInteger(raw)) return null;
  if (raw < 1 || raw > MAX_CART_LINE_QTY) return null;
  return raw;
}

export function parseCartStorage(raw: string | null): CartItemEntry[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const deduped = new Map<string, number>();
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const pid = "productId" in item && typeof item.productId === "string" ? item.productId.trim() : "";
      const qty = "quantity" in item ? sanitizeQuantity(item.quantity) : null;
      if (!isUuid(pid) || qty === null) continue;
      const nextQty = Math.min(MAX_CART_LINE_QTY, (deduped.get(pid) ?? 0) + qty);
      deduped.set(pid, nextQty);
      if (deduped.size >= MAX_CART_LINES) break;
    }
    return Array.from(deduped.entries()).map(([productId, quantity]) => ({ productId, quantity }));
  } catch {
    return [];
  }
}

export function upsertCartEntry(
  entries: CartItemEntry[],
  productId: string,
  addQuantity: number,
): { ok: true; items: CartItemEntry[] } | { ok: false; error: string } {
  if (!isUuid(productId)) {
    return { ok: false, error: "Invalid product ID." };
  }
  const qty = sanitizeQuantity(addQuantity);
  if (qty === null) {
    return { ok: false, error: `Quantity must be a whole number between 1 and ${MAX_CART_LINE_QTY}.` };
  }

  const existing = entries.find((e) => e.productId === productId);
  if (!existing && entries.length >= MAX_CART_LINES) {
    return { ok: false, error: `Cart cannot hold more than ${MAX_CART_LINES} distinct items.` };
  }

  if (existing) {
    const updatedQty = Math.min(MAX_CART_LINE_QTY, existing.quantity + qty);
    return {
      ok: true,
      items: entries.map((e) => (e.productId === productId ? { ...e, quantity: updatedQty } : e)),
    };
  }

  return { ok: true, items: [...entries, { productId, quantity: qty }] };
}

export function updateCartEntryQuantity(
  entries: CartItemEntry[],
  productId: string,
  quantity: number,
): { ok: true; items: CartItemEntry[] } | { ok: false; error: string } {
  if (!isUuid(productId)) {
    return { ok: false, error: "Invalid product ID." };
  }
  const qty = sanitizeQuantity(quantity);
  if (qty === null) {
    return { ok: false, error: `Quantity must be a whole number between 1 and ${MAX_CART_LINE_QTY}.` };
  }
  return {
    ok: true,
    items: entries.map((e) => (e.productId === productId ? { ...e, quantity: qty } : e)),
  };
}

export function removeCartEntry(entries: CartItemEntry[], productId: string): CartItemEntry[] {
  return entries.filter((e) => e.productId !== productId);
}
