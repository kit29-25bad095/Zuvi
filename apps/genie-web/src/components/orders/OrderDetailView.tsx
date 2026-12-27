"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  Info,
  MapPin,
  RefreshCw,
  StepForward,
  XCircle,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { OrderStatusBadge } from "./OrderStatusBadge";
import { OrderTimeline } from "./OrderTimeline";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineBanner } from "@/components/ui/FormField";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import type { BffErrorPayload } from "@/lib/schemas/account";
import {
  getOrderStatusLabel,
  type OrderCancelResponse,
  type OrderDetailRecord,
  type OrderSimulateNextResponse,
  type OrderTrackResponse,
} from "@/lib/schemas/orders";

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return "Unavailable";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function OrderDetailView({ orderId }: { orderId: string }) {
  const { status: authStatus } = useAuth();
  const [order, setOrder] = useState<OrderDetailRecord | null>(null);
  const [tracking, setTracking] = useState<OrderTrackResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [banner, setBanner] = useState<{
    tone: "success" | "warning" | "error";
    title?: string;
    message: string;
  } | null>(null);

  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [advancing, setAdvancing] = useState(false);

  const loadOrderAndTracking = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const [detailRes, trackRes] = await Promise.all([
          fetch(`/api/orders/${encodeURIComponent(orderId)}`, { cache: "no-store" }),
          fetch(`/api/orders/${encodeURIComponent(orderId)}/track`, { cache: "no-store" }),
        ]);

        const detailJson = (await detailRes.json().catch(() => null)) as
          | { success: true; order: OrderDetailRecord }
          | BffErrorPayload
          | null;

        if (!detailRes.ok || !detailJson || !detailJson.success) {
          const err = detailJson && !detailJson.success ? detailJson : null;
          setError(
            err?.message ||
              (detailRes.status === 404
                ? "Order not found or does not belong to your account."
                : detailRes.status === 400
                  ? "Invalid order reference format."
                  : "Unable to load order details.")
          );
          setOrder(null);
          setTracking(null);
          return;
        }

        setOrder(detailJson.order);

        const trackJson = (await trackRes.json().catch(() => null)) as
          | OrderTrackResponse
          | BffErrorPayload
          | null;
        if (trackRes.ok && trackJson && trackJson.success) {
          setTracking(trackJson);
        }
      } catch {
        setError("Could not reach the server to load this order.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderId]
  );

  useEffect(() => {
    if (authStatus === "authenticated") {
      void loadOrderAndTracking();
    } else if (authStatus === "unauthenticated") {
      setLoading(false);
    }
  }, [authStatus, loadOrderAndTracking]);

  async function handleConfirmCancel() {
    if (cancelling) return;
    setCancelling(true);
    setBanner(null);

    try {
      // Never auto-retry cancellation requests and never show success before backend confirms.
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );
      const json = (await response.json().catch(() => null)) as
        | OrderCancelResponse
        | BffErrorPayload
        | null;

      setCancelDialogOpen(false);

      if (!response.ok || !json || !json.success) {
        const err = json && !json.success ? json : null;
        setBanner({
          tone: response.status === 409 ? "warning" : "error",
          title: err?.error ?? "Cancellation not permitted",
          message:
            err?.message ||
            "The server could not cancel this order. Status has been refreshed.",
        });
        await loadOrderAndTracking({ silent: true });
        return;
      }

      setBanner({
        tone: "success",
        title: "Order cancelled",
        message: json.message || "Your order has been cancelled.",
      });
      await loadOrderAndTracking({ silent: true });
    } catch {
      setCancelDialogOpen(false);
      setBanner({
        tone: "error",
        title: "Cancellation request failed",
        message:
          "Zuvi did not automatically retry cancellation. Refresh the order status before taking further action.",
      });
    } finally {
      setCancelling(false);
    }
  }

  async function handleSimulateNext() {
    if (advancing) return;
    setAdvancing(true);
    setBanner(null);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(orderId)}/simulate-next`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        }
      );
      const json = (await response.json().catch(() => null)) as
        | OrderSimulateNextResponse
        | BffErrorPayload
        | null;

      if (!response.ok || !json || !json.success) {
        const err = json && !json.success ? json : null;
        setBanner({
          tone: response.status === 409 ? "warning" : "error",
          title: err?.error ?? "Could not advance demo status",
          message: err?.message || "Unable to advance simulated order status.",
        });
        await loadOrderAndTracking({ silent: true });
        return;
      }

      setBanner({
        tone: "success",
        title: "Simulated status advanced",
        message: `Demo order moved from ${getOrderStatusLabel(json.previousStatus)} to ${getOrderStatusLabel(json.status)}.`,
      });
      await loadOrderAndTracking({ silent: true });
    } catch {
      setBanner({
        tone: "error",
        message: "Could not reach the server to advance simulated status.",
      });
    } finally {
      setAdvancing(false);
    }
  }

  if (authStatus === "loading" || (authStatus === "authenticated" && loading)) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <LoadingSkeleton className="h-6 w-40" />
        <LoadingSkeleton className="h-40 w-full" />
        <LoadingSkeleton className="h-56 w-full" />
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<Info className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view this order"
          description="Order details, tracking status, and cancellation controls are strictly private to the order owner."
          action={
            <ButtonLink
              href={`/login?next=${encodeURIComponent(`/orders/${orderId}`)}`}
              variant="primary"
              size="md"
            >
              Sign in
            </ButtonLink>
          }
        />
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-forest"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Orders
        </Link>
        <ErrorState
          title="Could not load order"
          description={error || "Order not found."}
          action={
            <Button size="sm" variant="secondary" onClick={() => void loadOrderAndTracking()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  const effectiveStatus = tracking?.status ?? order.status;
  const canCancelFromBackend = tracking?.tracking.canCancel === true;
  const isTerminal = tracking?.tracking.isTerminal === true;

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-6">
        <Link
          href="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-forest"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to My Orders
        </Link>

        {/* Order Header */}
        <Surface tone="card" className="p-6 sm:p-7">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs text-ink-muted">
                  Ref {order.id.slice(0, 8)}
                </span>
                <OrderStatusBadge status={effectiveStatus} />
              </div>
              <h1 className="mt-2 font-display text-3xl font-medium tracking-[-0.02em] text-ink">
                {order.restaurant?.name ?? "Order Details"}
              </h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                {order.restaurant ? (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                    {order.restaurant.city} · {order.restaurant.cuisine}
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                  Placed {formatTimestamp(order.createdAt)}
                </span>
              </p>
              <p className="mt-2 font-mono text-[11px] text-ink-muted break-all">
                Order ID: {order.id}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Button
                size="sm"
                variant="secondary"
                disabled={refreshing}
                onClick={() => void loadOrderAndTracking({ silent: true })}
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Refresh status
              </Button>
            </div>
          </div>
        </Surface>

        {banner ? (
          <InlineBanner
            tone={banner.tone}
            title={banner.title}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        ) : null}

        {/* Simulated Tracking Section */}
        <section id="tracking" aria-labelledby="tracking-heading" className="scroll-mt-24">
          <Surface tone="card" className="p-6 sm:p-7 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
                  Order Progress
                </p>
                <h2 id="tracking-heading" className="mt-2 font-display text-2xl font-medium text-ink">
                  Simulated Tracking
                </h2>
              </div>

              {tracking && !isTerminal && tracking.tracking.nextStage ? (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={advancing || refreshing}
                  onClick={() => void handleSimulateNext()}
                  title="Advance simulated lifecycle stage by one step"
                >
                  <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
                  {advancing
                    ? "Advancing…"
                    : `Demo: Next stage (${getOrderStatusLabel(tracking.tracking.nextStage)})`}
                </Button>
              ) : null}
            </div>

            {/* Mandatory transparency disclosure */}
            <div
              role="note"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-saffron-border bg-saffron-soft px-4 py-3.5 text-xs leading-relaxed text-ink"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-saffron-ink"
                aria-hidden="true"
              />
              <div>
                <strong className="font-bold text-saffron-ink">
                  Demo tracking — order progress is simulated. This is not live GPS tracking or a real-time driver location.
                </strong>{" "}
                No live delivery courier, map route, or GPS coordinates are used.
                {tracking?.tracking.note ? (
                  <p className="mt-1 text-ink-secondary">{tracking.tracking.note}</p>
                ) : null}
              </div>
            </div>

            <OrderTimeline
              currentStatus={effectiveStatus}
              stages={tracking?.tracking.stages}
              placedAt={tracking?.placedAt ?? order.createdAt}
              updatedAt={tracking?.updatedAt ?? order.updatedAt}
            />

            {tracking && !isTerminal && tracking.tracking.estimatedDeliveryMinutes > 0 ? (
              <div className="rounded-[var(--radius-sm)] border border-line bg-surface/60 px-4 py-3 text-xs text-ink-secondary">
                <strong className="font-semibold text-ink">
                  Simulated demo ETA estimate:
                </strong>{" "}
                approximately {tracking.tracking.estimatedDeliveryMinutes} min remaining
                {tracking.tracking.estimatedDeliveryAt
                  ? ` (around ${formatTimestamp(tracking.tracking.estimatedDeliveryAt)})`
                  : ""}
                . This is a calculated demo estimate, not a live driver ETA.
              </div>
            ) : null}

            {/* Cancellation area (strictly driven by backend canCancel) */}
            {tracking ? (
              <div className="flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs leading-relaxed text-ink-muted">
                  {tracking.tracking.cancellationPolicy}
                </p>

                {canCancelFromBackend ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={cancelling}
                    onClick={() => setCancelDialogOpen(true)}
                    className="shrink-0 border border-block-border bg-block-bg/40 text-block hover:bg-block-bg"
                  >
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    Cancel order
                  </Button>
                ) : null}
              </div>
            ) : null}
          </Surface>
        </section>

        {/* Historical Snapshot Items & Pricing */}
        <Surface tone="card" padded={false} className="overflow-hidden">
          <div className="border-b border-line bg-surface/55 px-6 py-4">
            <h2 className="font-display text-xl font-medium text-ink">
              Order snapshot ({order.itemCount} item{order.itemCount === 1 ? "" : "s"})
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Shows historical dish names and prices recorded at order placement — never live catalogue prices.
            </p>
          </div>

          <ul className="divide-y divide-line px-6">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-start justify-between gap-4 py-4 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-ink">
                    {item.quantity}× {item.dishNameSnapshot}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Dish ID {item.dishId} · Recorded unit price ₹{item.unitPrice}
                  </p>
                </div>
                <p className="shrink-0 font-semibold text-ink">₹{item.lineTotal}</p>
              </li>
            ))}
          </ul>

          <dl className="space-y-1.5 border-t border-line bg-ivory/75 px-6 py-4 text-sm">
            <div className="flex justify-between text-ink-secondary">
              <dt>Subtotal</dt>
              <dd>₹{order.subtotal}</dd>
            </div>
            <div className="flex justify-between text-ink-secondary">
              <dt>Delivery fee</dt>
              <dd>{order.deliveryFee === 0 ? "Free" : `₹${order.deliveryFee}`}</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2.5 text-base font-semibold text-ink">
              <dt>Final order total</dt>
              <dd>₹{order.total}</dd>
            </div>
          </dl>
        </Surface>

        {/* Delivery Address & Transparency note on historical OAP */}
        <div className="grid gap-4 sm:grid-cols-2">
          <Surface tone="sand" className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Delivery Address
            </p>
            <p className="mt-1.5 font-medium text-ink">{order.address.label}</p>
            <p className="mt-0.5 text-sm text-ink-secondary">{order.address.addressLine}</p>
            <p className="mt-0.5 text-xs text-ink-muted">{order.address.city}</p>
          </Surface>

          <Surface tone="sand" className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-muted">
              Assurance Metadata
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
              The existing <code className="rounded bg-card px-1 py-0.5">GET /api/orders/:orderId</code> endpoint returns the historical order snapshot without linking the original Order Assurance Passport ID. No unverified assurance claims are fabricated here.
            </p>
          </Surface>
        </div>
      </div>

      <ConfirmDialog
        open={cancelDialogOpen}
        title="Cancel this order?"
        description={`Request cancellation for order ${order.id.slice(0, 8)} (${order.restaurant?.name ?? "restaurant"}). Cancellation cannot be undone once confirmed by the server.`}
        confirmLabel="Confirm cancellation"
        tone="danger"
        busy={cancelling}
        requireCheckboxLabel="I understand this cancellation cannot be reversed once confirmed."
        onCancel={() => setCancelDialogOpen(false)}
        onConfirm={() => void handleConfirmCancel()}
      />
    </>
  );
}
