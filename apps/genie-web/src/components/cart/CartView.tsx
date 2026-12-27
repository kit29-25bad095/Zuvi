"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCart } from "./CartProvider";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineBanner } from "@/components/ui/FormField";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";

export function CartView() {
  const { status: authStatus } = useAuth();
  const { cart, loading, error, refreshCart, updateQuantity, removeItem, clearCart } =
    useCart();

  const [busyItemId, setBusyItemId] = useState<string | null>(null);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(
    null
  );

  if (authStatus === "loading" || (authStatus === "authenticated" && loading && !cart)) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <LoadingSkeleton className="h-10 w-48" />
        <LoadingSkeleton className="h-28 w-full" />
        <LoadingSkeleton className="h-48 w-full" />
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your Smart Cart"
          description="Your cart is persisted securely with your account and checked against your saved dietary and allergen profile."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/login?next=/cart" variant="primary" size="md">
                Sign in
              </ButtonLink>
              <ButtonLink href="/restaurants" variant="secondary" size="md">
                Browse restaurants
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl">
        <ErrorState
          title="Unable to load cart"
          description={error}
          action={
            <Button size="sm" variant="secondary" onClick={() => void refreshCart()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  if (!cart || cart.items.length === 0 || !cart.restaurant) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShoppingBag className="h-5 w-5" aria-hidden="true" />}
          title="Your cart is empty"
          description="Add dishes from any restaurant menu. Zuvi checks dietary compatibility and allergen metadata before adding items."
          action={
            <ButtonLink href="/restaurants" variant="primary" size="md">
              Browse live restaurants
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
          }
        />
      </div>
    );
  }

  async function handleQtyChange(itemId: string, nextQty: number) {
    if (nextQty < 1 || nextQty > 99) return;
    setBusyItemId(itemId);
    setBanner(null);
    const result = await updateQuantity(itemId, nextQty);
    setBusyItemId(null);
    if (!result.ok) {
      setBanner({
        tone: "error",
        message: result.message || "Could not update quantity.",
      });
    }
  }

  async function handleRemove(itemId: string, dishName: string) {
    setBusyItemId(itemId);
    setBanner(null);
    const result = await removeItem(itemId);
    setBusyItemId(null);
    if (!result.ok) {
      setBanner({
        tone: "error",
        message: result.message || "Could not remove item.",
      });
      return;
    }
    setBanner({
      tone: "success",
      message: `Removed "${dishName}". Any prior order preview has been invalidated.`,
    });
  }

  async function handleClear() {
    setClearing(true);
    setBanner(null);
    const result = await clearCart();
    setClearing(false);
    setConfirmClearOpen(false);
    if (!result.ok) {
      setBanner({
        tone: "error",
        message: result.message || "Could not clear cart.",
      });
    }
  }

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
              Smart Cart
            </p>
            <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
              Review your dishes
            </h1>
            <p className="mt-1 text-sm text-ink-secondary">
              Prices and subtotals come directly from Neon PostgreSQL. Single-restaurant carts enforced.
            </p>
          </div>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setConfirmClearOpen(true)}
            className="text-block hover:bg-block-bg"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear cart
          </Button>
        </div>

        {banner ? (
          <InlineBanner
            tone={banner.tone}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        ) : null}

        {/* Restaurant header */}
        <Surface tone="sand" className="flex flex-wrap items-center justify-between gap-3 p-5">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/restaurants/${cart.restaurant.id}`}
                className="font-display text-xl font-medium text-forest hover:underline underline-offset-4"
              >
                {cart.restaurant.name}
              </Link>
              <Badge variant={cart.restaurant.isOpen ? "pass" : "block"}>
                {cart.restaurant.isOpen ? "Open" : "Closed"}
              </Badge>
            </div>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                {cart.restaurant.city} · {cart.restaurant.cuisine}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                Max prep {cart.maxPrepMinutes} min
              </span>
            </p>
          </div>
          <Link
            href={`/restaurants/${cart.restaurant.id}`}
            className="text-xs font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
          >
            Add more dishes →
          </Link>
        </Surface>

        {!cart.restaurant.isOpen ? (
          <InlineBanner
            tone="error"
            title="Kitchen is currently closed"
            message="The Order Assurance Engine will block confirming this order while the restaurant is closed."
          />
        ) : null}

        {cart.hasUncertainAllergenMetadata ? (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-uncertain-border bg-uncertain-bg px-4 py-3 text-sm"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-uncertain" aria-hidden="true" />
            <p className="text-ink">
              <strong className="font-semibold text-uncertain">Allergen metadata uncertain:</strong>{" "}
              {cart.allergenSafetyNote ||
                "One or more items have empty allergen metadata, which does NOT prove they are allergen-free."}
            </p>
          </div>
        ) : null}

        {/* Items */}
        <Surface tone="card" padded={false} className="overflow-hidden">
          <ul className="divide-y divide-line">
            {cart.items.map((item) => {
              const busy = busyItemId === item.id;
              return (
                <li
                  key={item.id}
                  className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-lg font-medium text-ink">
                        {item.name}
                      </span>
                      <Badge variant="neutral">{item.vegType}</Badge>
                      {item.jainFriendly ? <Badge variant="sage">Jain</Badge> : null}
                      {item.allergenMetadataStatus === "MISSING" ? (
                        <Badge variant="uncertain">Allergens missing</Badge>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs text-ink-secondary">
                      ₹{item.unitPrice} each · {item.prepMinutes} min · Spice {item.spiceLevel}/5
                      {item.allergenMetadataStatus === "DECLARED"
                        ? ` · Allergens: ${item.allergens.join(", ")}`
                        : " · Allergen list empty (not proof of allergen-free)"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <div className="inline-flex items-center rounded-full border border-line-strong bg-ivory p-0.5">
                      <button
                        type="button"
                        disabled={busy || item.quantity <= 1}
                        onClick={() => void handleQtyChange(item.id, item.quantity - 1)}
                        aria-label={`Decrease quantity for ${item.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface disabled:opacity-40"
                      >
                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <span className="min-w-[2.25rem] text-center text-sm font-bold text-ink">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={busy || item.quantity >= 99}
                        onClick={() => void handleQtyChange(item.id, item.quantity + 1)}
                        aria-label={`Increase quantity for ${item.name}`}
                        className="flex h-10 w-10 items-center justify-center rounded-full text-ink transition-colors hover:bg-surface disabled:opacity-40"
                      >
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    <p className="w-20 text-right font-display text-lg font-semibold text-cocoa">
                      ₹{item.lineTotal}
                    </p>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemove(item.id, item.name)}
                      aria-label={`Remove ${item.name}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-block-bg hover:text-block disabled:opacity-40"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Surface>

        {/* Subtotal + Proceed */}
        <Surface tone="cocoa" className="p-6 sm:p-7">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-saffron">
                Backend-verified subtotal ({cart.itemCount} item{cart.itemCount === 1 ? "" : "s"})
              </p>
              <p className="mt-1 font-display text-4xl font-medium text-card">
                ₹{cart.subtotal}
              </p>
              <p className="mt-1.5 text-xs text-ivory/75">
                Delivery fee, ETA, budget, and full Order Assurance Passport are computed on the next step.
              </p>
            </div>

            <ButtonLink href="/checkout" variant="primary" size="lg" className="shrink-0">
              Preview Order &amp; Passport
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </ButtonLink>
          </div>
        </Surface>
      </div>

      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear your cart?"
        description="Remove all items from your active cart? Any pending order preview will be invalidated."
        confirmLabel="Clear cart"
        tone="danger"
        busy={clearing}
        onCancel={() => setConfirmClearOpen(false)}
        onConfirm={() => void handleClear()}
      />
    </>
  );
}
