"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/cart/CartProvider";
import { OrderAssurancePassportCard } from "@/components/trust/OrderAssurancePassportCard";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { EmptyState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import type { BffErrorPayload, ZuviAddress } from "@/lib/schemas/account";
import type {
  ConfirmOrderResponse,
  OrderAssurancePassport,
  OrderPreviewResponse,
} from "@/lib/schemas/commerce";

function useCountdown(expiresAt: string | null): { label: string; expired: boolean } {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!expiresAt) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [expiresAt]);

  if (!expiresAt) return { label: "", expired: false };
  const remainingMs = new Date(expiresAt).getTime() - now;
  if (remainingMs <= 0) return { label: "Expired", expired: true };
  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return {
    label: `${mins}:${String(secs).padStart(2, "0")} remaining`,
    expired: false,
  };
}

export function CheckoutView() {
  const { status: authStatus } = useAuth();
  const { cart, refreshCart } = useCart();

  const [addresses, setAddresses] = useState<ZuviAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [loadingAddresses, setLoadingAddresses] = useState(true);

  const [preview, setPreview] = useState<OrderPreviewResponse | null>(null);
  const [blockedPassport, setBlockedPassport] = useState<OrderAssurancePassport | null>(null);
  const [generatingPreview, setGeneratingPreview] = useState(false);

  const [humanConfirmed, setHumanConfirmed] = useState(false);
  const [extraConfirmed, setExtraConfirmed] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [confirmedResult, setConfirmedResult] = useState<ConfirmOrderResponse | null>(null);

  const [banner, setBanner] = useState<{
    tone: "success" | "warning" | "error";
    title?: string;
    message: string;
  } | null>(null);

  const countdown = useCountdown(preview?.status === "pending" ? preview.expiresAt : null);

  const loadAddresses = useCallback(async () => {
    setLoadingAddresses(true);
    try {
      const response = await fetch("/api/addresses", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as
        | { success: true; addresses: ZuviAddress[] }
        | BffErrorPayload
        | null;
      if (response.ok && data && data.success) {
        setAddresses(data.addresses);
        const def = data.addresses.find((a) => a.isDefault) ?? data.addresses[0];
        if (def) setSelectedAddressId(def.id);
      }
    } finally {
      setLoadingAddresses(false);
    }
  }, []);

  useEffect(() => {
    if (authStatus === "authenticated") {
      void loadAddresses();
    } else if (authStatus === "unauthenticated") {
      setLoadingAddresses(false);
    }
  }, [authStatus, loadAddresses]);

  async function handleGeneratePreview() {
    setBanner(null);
    setBlockedPassport(null);
    setHumanConfirmed(false);
    setExtraConfirmed(false);
    setGeneratingPreview(true);
    try {
      const requestBody = JSON.stringify(
        selectedAddressId ? { addressId: selectedAddressId } : {}
      );
      const response = await fetch("/api/orders/preview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: requestBody,
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true; preview: OrderPreviewResponse }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        setPreview(null);

        // Commerce API returns 422/409 without a confirmationId when OAE returns BLOCK or UNCERTAIN.
        // Fetch the full evaluated Order Assurance Passport via /api/assurance/evaluate so users see every check clearly.
        if (response.status === 422 || response.status === 409) {
          const evalRes = await fetch("/api/assurance/evaluate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: requestBody,
          }).catch(() => null);
          const evalData = (await evalRes?.json().catch(() => null)) as
            | { success: true; passport: OrderAssurancePassport }
            | null;
          if (evalRes?.ok && evalData?.success && evalData.passport) {
            setBlockedPassport(evalData.passport);
            setBanner({
              tone: evalData.passport.overallStatus === "UNCERTAIN" ? "warning" : "error",
              title: `Assurance ${evalData.passport.overallStatus} — confirmation blocked`,
              message:
                err?.message ||
                "Review the Order Assurance Passport below and adjust your cart or preferences before ordering.",
            });
            return;
          }
        }

        setBanner({
          tone: "error",
          title: err?.error ?? "Preview failed",
          message: err?.message || "Unable to generate order preview.",
        });
        return;
      }

      setBlockedPassport(null);
      setPreview(data.preview);
      setBanner({
        tone:
          data.preview.assuranceReport.overallStatus === "PASS"
            ? "success"
            : data.preview.assuranceReport.overallStatus === "UNCERTAIN"
              ? "warning"
              : "error",
        title: `Preview generated (${data.preview.assuranceReport.overallStatus})`,
        message:
          data.preview.assuranceReport.overallStatus === "PASS"
            ? "All Order Assurance Engine checks passed. Review the passport and confirm explicitly when ready."
            : "Confirmation is disabled until blocking or uncertain issues are resolved.",
      });
    } catch {
      setBanner({
        tone: "error",
        message: "Could not reach the server to generate a preview.",
      });
    } finally {
      setGeneratingPreview(false);
    }
  }

  async function handleConfirmOrder() {
    if (!preview || confirming) return;
    if (preview.assuranceReport.overallStatus !== "PASS" || !preview.canConfirm) {
      return;
    }
    if (countdown.expired) {
      setBanner({
        tone: "warning",
        title: "Preview expired",
        message: "This confirmation token has expired. Generate a fresh preview before placing the order.",
      });
      return;
    }
    if (!humanConfirmed) return;
    if (preview.requiresExtraConfirmation && !extraConfirmed) return;

    // Never retry failed order confirmation automatically.
    setConfirming(true);
    setBanner(null);
    try {
      const response = await fetch("/api/orders/confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmationId: preview.confirmationId,
          ...(preview.requiresExtraConfirmation ? { extraConfirmed: true } : {}),
        }),
      });
      const data = (await response.json().catch(() => null)) as
        | ConfirmOrderResponse
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        const staleCodes = new Set([
          "CONSTRAINTS_CHANGED",
          "PREVIEW_INVALIDATED",
          "PREVIEW_EXPIRED",
          "CONFIRMATION_ALREADY_USED",
        ]);
        const isStale = err?.error ? staleCodes.has(err.error) : false;
        setBanner({
          tone: isStale ? "warning" : "error",
          title: err?.error ?? "Order confirmation blocked",
          message:
            err?.message ||
            "Order was not placed. Generate a fresh preview to revalidate your cart and constraints.",
        });
        if (isStale) {
          setPreview((prev) =>
            prev ? { ...prev, status: err?.error === "PREVIEW_EXPIRED" ? "expired" : "invalidated", canConfirm: false } : null
          );
        }
        return;
      }

      setConfirmedResult(data);
      setPreview(null);
      await refreshCart();
    } catch {
      setBanner({
        tone: "error",
        title: "Confirmation did not complete",
        message:
          "The request could not be completed. Zuvi does NOT automatically retry order confirmations — check your order status before trying again.",
      });
    } finally {
      setConfirming(false);
    }
  }

  if (authStatus === "loading") {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <LoadingSkeleton className="h-10 w-64" />
        <LoadingSkeleton className="h-48 w-full" />
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to preview your order"
          description="Order Assurance Passports and secure order confirmations require an authenticated session."
          action={
            <ButtonLink href="/login?next=/checkout" variant="primary" size="md">
              Sign in
            </ButtonLink>
          }
        />
      </div>
    );
  }

  if (confirmedResult) {
    const orderTotal =
      confirmedResult.order.total ?? confirmedResult.order.totalAmount;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Surface tone="card" className="border-pass-border p-8 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-pass-bg text-pass">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-pass">
            Order Placed
          </p>
          <h1 className="mt-1 font-display text-3xl font-medium text-ink">
            Confirmed with Proof Before Place
          </h1>
          <p className="mt-2 text-sm text-ink-secondary">
            Order ID: <code className="font-mono text-xs text-ink">{confirmedResult.order.id}</code>
          </p>
          {orderTotal !== undefined ? (
            <p className="mt-2 font-display text-2xl font-medium text-ink">
              Total: ₹{orderTotal}
            </p>
          ) : null}

          <div className="mt-5 rounded-[var(--radius-sm)] border border-line bg-surface/65 p-3.5 text-left text-xs leading-relaxed text-ink-secondary">
            <p>
              <strong className="text-ink">Simulation notice:</strong>{" "}
              {confirmedResult.simulationNote ||
                "This is a simulated order placed against the Zuvi prototype database."}
            </p>
            <p className="mt-1">
              You can inspect the historical snapshot, view simulated tracking status, or cancel while eligible from My Orders.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <ButtonLink href={`/orders/${confirmedResult.order.id}`} variant="primary" size="md">
              View order &amp; tracking
            </ButtonLink>
            <ButtonLink href="/orders" variant="secondary" size="md">
              My Orders
            </ButtonLink>
          </div>
        </Surface>
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<ShieldCheck className="h-5 w-5" aria-hidden="true" />}
          title="No items to preview"
          description="Add dishes to your cart first so Zuvi can generate an Order Assurance Passport."
          action={
            <ButtonLink href="/restaurants" variant="primary" size="md">
              Browse restaurants
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const canAttemptConfirm =
    preview !== null &&
    preview.status === "pending" &&
    preview.canConfirm &&
    preview.assuranceReport.overallStatus === "PASS" &&
    !countdown.expired;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link
        href="/cart"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-forest"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to cart
      </Link>

      <div>
        <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
          Proof Before Place
        </p>
        <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
          Order Preview &amp; Assurance
        </h1>
        <p className="mt-1.5 text-sm text-ink-secondary">
          Generate an Order Assurance Passport backed by the deterministic backend OAE before placing any order.
        </p>
      </div>

      {banner ? (
        <InlineBanner
          tone={banner.tone}
          title={banner.title}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      ) : null}

      {/* Step 1: Select Address & Generate Preview */}
      <Surface tone="sand" className="p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="flex-1">
            <label
              htmlFor="checkout-address"
              className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-ink-secondary"
            >
              Delivery address
            </label>
            {loadingAddresses ? (
              <LoadingSkeleton className="h-10 w-full" />
            ) : addresses.length === 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-uncertain-border bg-uncertain-bg px-3.5 py-2.5 text-xs text-ink">
                No saved addresses yet.{" "}
                <Link href="/account" className="font-semibold text-forest underline">
                  Add a delivery address in Account →
                </Link>
              </div>
            ) : (
              <select
                id="checkout-address"
                value={selectedAddressId}
                onChange={(e) => {
                  setSelectedAddressId(e.target.value);
                  setPreview(null);
                  setHumanConfirmed(false);
                  setExtraConfirmed(false);
                }}
                className={INPUT_CLASSES}
              >
                {addresses.map((addr) => (
                  <option key={addr.id} value={addr.id}>
                    {addr.label} — {addr.addressLine}, {addr.city}
                    {addr.isDefault ? " (Default)" : ""}
                  </option>
                ))}
              </select>
            )}
          </div>

          <Button
            onClick={() => void handleGeneratePreview()}
            disabled={generatingPreview || addresses.length === 0}
            className="shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${generatingPreview ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            {generatingPreview
              ? "Evaluating…"
              : preview
                ? "Regenerate preview"
                : "Generate preview & passport"}
          </Button>
        </div>
      </Surface>

      {/* Non-PASS evaluated passport (no confirmationId issued by backend) */}
      {!preview && blockedPassport ? (
        <div className="space-y-6">
          <OrderAssurancePassportCard passport={blockedPassport} />
          <Surface tone="card" className="border-line-strong bg-surface/55 p-6">
            <h2 className="font-display text-xl font-medium text-ink">
              Confirmation disabled
            </h2>
            <p className="mt-1.5 text-sm text-ink-secondary">
              No confirmation ID was issued because the Order Assurance Engine returned{" "}
              <strong>{blockedPassport.overallStatus}</strong>. Update your cart or preferences, then run a fresh evaluation.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                href="/cart"
                className="inline-flex h-9 items-center rounded-[var(--radius-sm)] border border-line-strong bg-card px-4 text-xs font-medium text-forest hover:bg-surface"
              >
                Adjust cart
              </Link>
              <Link
                href="/preferences"
                className="inline-flex h-9 items-center rounded-[var(--radius-sm)] border border-line-strong bg-card px-4 text-xs font-medium text-forest hover:bg-surface"
              >
                Review preferences
              </Link>
            </div>
          </Surface>
        </div>
      ) : null}

      {/* Step 2: Preview Snapshot + OAP + Confirmation Safeguards */}
      {preview ? (
        <div className="space-y-6">
          {/* Pricing, Items & Expiry */}
          <Surface tone="card" className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
              <div>
                <h2 className="font-display text-xl font-medium text-ink">
                  Verified Snapshot · {preview.snapshot.restaurant.name}
                </h2>
                <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                    {preview.snapshot.address.label}, {preview.snapshot.address.city}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                    ETA ~{preview.snapshot.eta.estimatedMinutes} min (estimate)
                  </span>
                </p>
              </div>
              <Badge variant={countdown.expired || preview.status !== "pending" ? "block" : "sage"}>
                {preview.status !== "pending"
                  ? preview.status.toUpperCase()
                  : countdown.label}
              </Badge>
            </div>

            <ul className="divide-y divide-line py-2 text-sm">
              {preview.snapshot.items.map((item) => (
                <li key={item.dishId} className="flex items-center justify-between py-2.5">
                  <span className="text-ink">
                    {item.quantity}× {item.dishName}{" "}
                    <span className="text-xs text-ink-muted">(₹{item.unitPrice} each)</span>
                  </span>
                  <span className="font-medium text-ink">₹{item.lineTotal}</span>
                </li>
              ))}
            </ul>

            <dl className="mt-2 space-y-1.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between text-ink-secondary">
                <dt>Subtotal</dt>
                <dd>₹{preview.snapshot.subtotal}</dd>
              </div>
              <div className="flex justify-between text-ink-secondary">
                <dt>Delivery fee</dt>
                <dd>
                  {preview.snapshot.deliveryFee === 0
                    ? "Free"
                    : `₹${preview.snapshot.deliveryFee}`}
                </dd>
              </div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-semibold text-ink">
                <dt>Total payable</dt>
                <dd>₹{preview.snapshot.total}</dd>
              </div>
            </dl>
          </Surface>

          {/* Order Assurance Passport */}
          <OrderAssurancePassportCard passport={preview.assuranceReport} />

          {/* Confirmation Safeguard Panel */}
          <Surface
            tone="card"
            className={`p-6 ${
              canAttemptConfirm
                ? "border-forest/40"
                : "border-line-strong bg-surface/50"
            }`}
          >
            <h2 className="font-display text-xl font-medium text-ink">
              Explicit Order Confirmation
            </h2>

            {!canAttemptConfirm ? (
              <div className="mt-3 space-y-3">
                <p className="text-sm text-ink-secondary">
                  {countdown.expired
                    ? "This preview has expired. Generate a fresh preview before confirming."
                    : preview.status !== "pending"
                      ? `This preview is ${preview.status} and cannot be confirmed.`
                      : "Confirmation is blocked because the Order Assurance Passport status is not PASS. Adjust your cart or preferences, then generate a fresh preview."}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void handleGeneratePreview()}
                  disabled={generatingPreview}
                >
                  Generate fresh preview
                </Button>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border border-line-strong bg-ivory p-4 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={humanConfirmed}
                    onChange={(e) => setHumanConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-coral-deep"
                  />
                  <span>
                    I reviewed the verified items, total of{" "}
                    <strong>₹{preview.snapshot.total}</strong>, and the Order Assurance Passport, and explicitly authorize placing this order.
                  </span>
                </label>

                {preview.requiresExtraConfirmation ? (
                  <label className="flex cursor-pointer items-start gap-3 rounded-[var(--radius-md)] border-2 border-saffron-border bg-saffron-soft p-4 text-sm text-ink">
                    <input
                      type="checkbox"
                      checked={extraConfirmed}
                      onChange={(e) => setExtraConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-coral-deep"
                    />
                    <span>
                      <span className="inline-flex items-center gap-1.5 font-bold text-saffron-ink">
                        <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        High-value extra confirmation (above ₹{preview.assuranceReport.highValueThreshold}):
                      </span>{" "}
                      I specifically confirm placing this high-value order for{" "}
                      <strong>₹{preview.snapshot.total}</strong>.
                    </span>
                  </label>
                ) : null}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <p className="text-xs text-ink-muted">
                    Single-use confirmation ID · Backend revalidates cart &amp; ledger on submit.
                  </p>
                  <Button
                    size="lg"
                    disabled={
                      confirming ||
                      !humanConfirmed ||
                      (preview.requiresExtraConfirmation && !extraConfirmed)
                    }
                    onClick={() => void handleConfirmOrder()}
                  >
                    {confirming ? "Revalidating & placing…" : `Confirm & Place Order (₹${preview.snapshot.total})`}
                  </Button>
                </div>
              </div>
            )}
          </Surface>
        </div>
      ) : null}
    </div>
  );
}
