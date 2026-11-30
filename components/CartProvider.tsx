"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import {
  CART_STORAGE_KEY,
  parseCartStorage,
  removeCartEntry,
  updateCartEntryQuantity,
  upsertCartEntry,
  type CartItemEntry,
} from "@/lib/orders/cart";

export type CartContextValue = {
  items: CartItemEntry[];
  totalCount: number;
  addItem: (productId: string, quantity?: number) => { ok: true } | { ok: false; error: string };
  setQuantity: (productId: string, quantity: number) => { ok: true } | { ok: false; error: string };
  removeItem: (productId: string) => void;
  clearCart: () => void;
};

const DEFAULT_CART_CONTEXT: CartContextValue = {
  items: [],
  totalCount: 0,
  addItem: () => ({ ok: false, error: "Cart unavailable" }),
  setQuantity: () => ({ ok: false, error: "Cart unavailable" }),
  removeItem: () => undefined,
  clearCart: () => undefined,
};

const CartContext = createContext<CartContextValue>(DEFAULT_CART_CONTEXT);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItemEntry[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CART_STORAGE_KEY);
      setItems(parseCartStorage(stored));
    } catch {
      setItems([]);
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota or private browsing write failures.
    }
  }, [items, hydrated]);

  const addItem = useCallback((productId: string, quantity = 1) => {
    let outcome: { ok: true } | { ok: false; error: string } = { ok: true };
    setItems((prev) => {
      const res = upsertCartEntry(prev, productId, quantity);
      if (!res.ok) {
        outcome = { ok: false, error: res.error };
        return prev;
      }
      return res.items;
    });
    return outcome;
  }, []);

  const setQuantity = useCallback((productId: string, quantity: number) => {
    let outcome: { ok: true } | { ok: false; error: string } = { ok: true };
    setItems((prev) => {
      const res = updateCartEntryQuantity(prev, productId, quantity);
      if (!res.ok) {
        outcome = { ok: false, error: res.error };
        return prev;
      }
      return res.items;
    });
    return outcome;
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => removeCartEntry(prev, productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const totalCount = useMemo(
    () => items.reduce((sum, item) => sum + item.quantity, 0),
    [items],
  );

  const value = useMemo<CartContextValue>(
    () => ({ items, totalCount, addItem, setQuantity, removeItem, clearCart }),
    [items, totalCount, addItem, setQuantity, removeItem, clearCart],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  return useContext(CartContext);
}
