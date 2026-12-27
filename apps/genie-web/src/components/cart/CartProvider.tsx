"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useAuth } from "@/components/auth/AuthProvider";
import type { BffErrorPayload } from "@/lib/schemas/account";
import type { CartView } from "@/lib/schemas/commerce";

export interface CartActionResult {
  ok: boolean;
  status?: number;
  errorCode?: string;
  message?: string;
}

interface CartContextValue {
  cart: CartView | null;
  loading: boolean;
  error: string | null;
  itemCount: number;
  refreshCart: () => Promise<void>;
  addItem: (dishId: string, quantity?: number) => Promise<CartActionResult>;
  updateQuantity: (itemId: string, quantity: number) => Promise<CartActionResult>;
  removeItem: (itemId: string) => Promise<CartActionResult>;
  clearCart: () => Promise<CartActionResult>;
}

const CartContext = createContext<CartContextValue | null>(null);

/**
 * Keeps cart state synchronized strictly with the backend Commerce API via BFF.
 * Never persists prices/totals in browser storage and never calculates authoritative totals client-side.
 */
export function CartProvider({ children }: { children: React.ReactNode }) {
  const { status: authStatus } = useAuth();
  const [cart, setCart] = useState<CartView | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCart = useCallback(async () => {
    if (authStatus !== "authenticated") {
      setCart(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/cart", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as
        | { success: true; cart: CartView }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        if (response.status === 401) {
          setCart(null);
          return;
        }
        setError((data && !data.success ? data.message : null) || "Unable to load cart.");
        return;
      }
      setCart(data.cart);
    } catch {
      setError("Could not reach the server to load your cart.");
    } finally {
      setLoading(false);
    }
  }, [authStatus]);

  useEffect(() => {
    if (authStatus === "authenticated") {
      void refreshCart();
    } else if (authStatus === "unauthenticated") {
      setCart(null);
      setError(null);
      setLoading(false);
    }
  }, [authStatus, refreshCart]);

  const addItem = useCallback(
    async (dishId: string, quantity = 1): Promise<CartActionResult> => {
      try {
        const response = await fetch("/api/cart/items", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ dishId, quantity }),
        });
        const data = (await response.json().catch(() => null)) as
          | { success: true; cart: CartView }
          | BffErrorPayload
          | null;

        if (!response.ok || !data || !data.success) {
          const err = data && !data.success ? data : null;
          return {
            ok: false,
            status: response.status,
            errorCode: err?.error ?? "CART_ERROR",
            message: err?.message ?? "Could not add this dish to your cart.",
          };
        }
        setCart(data.cart);
        return { ok: true };
      } catch {
        return {
          ok: false,
          errorCode: "NETWORK_ERROR",
          message: "Could not reach the server. Please try again.",
        };
      }
    },
    []
  );

  const updateQuantity = useCallback(
    async (itemId: string, quantity: number): Promise<CartActionResult> => {
      try {
        const response = await fetch(`/api/cart/items/${encodeURIComponent(itemId)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ quantity }),
        });
        const data = (await response.json().catch(() => null)) as
          | { success: true; cart: CartView }
          | BffErrorPayload
          | null;

        if (!response.ok || !data || !data.success) {
          const err = data && !data.success ? data : null;
          return {
            ok: false,
            status: response.status,
            errorCode: err?.error ?? "CART_ERROR",
            message: err?.message ?? "Could not update item quantity.",
          };
        }
        setCart(data.cart);
        return { ok: true };
      } catch {
        return {
          ok: false,
          errorCode: "NETWORK_ERROR",
          message: "Could not reach the server. Please try again.",
        };
      }
    },
    []
  );

  const removeItem = useCallback(async (itemId: string): Promise<CartActionResult> => {
    try {
      const response = await fetch(`/api/cart/items/${encodeURIComponent(itemId)}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true; cart: CartView }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        return {
          ok: false,
          status: response.status,
          errorCode: err?.error ?? "CART_ERROR",
          message: err?.message ?? "Could not remove this item.",
        };
      }
      setCart(data.cart);
      return { ok: true };
    } catch {
      return {
        ok: false,
        errorCode: "NETWORK_ERROR",
        message: "Could not reach the server. Please try again.",
      };
    }
  }, []);

  const clearCart = useCallback(async (): Promise<CartActionResult> => {
    try {
      const response = await fetch("/api/cart", { method: "DELETE" });
      const data = (await response.json().catch(() => null)) as
        | { success: true; cart: CartView }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        return {
          ok: false,
          status: response.status,
          errorCode: err?.error ?? "CART_ERROR",
          message: err?.message ?? "Could not clear your cart.",
        };
      }
      setCart(data.cart);
      return { ok: true };
    } catch {
      return {
        ok: false,
        errorCode: "NETWORK_ERROR",
        message: "Could not reach the server. Please try again.",
      };
    }
  }, []);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        error,
        itemCount: cart?.itemCount ?? 0,
        refreshCart,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used within CartProvider.");
  }
  return ctx;
}
