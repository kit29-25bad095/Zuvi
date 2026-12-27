"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  RefreshCw,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { OrderStatusBadge } from "./OrderStatusBadge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import {
  getOrderStatusLabel,
  ORDER_STATUS_VALUES,
  type OrderListResponse,
} from "@/lib/schemas/orders";

function formatOrderDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function OrdersListView() {
  const { status: authStatus } = useAuth();
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OrderListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadOrders = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "10",
        });
        if (statusFilter) params.set("status", statusFilter);

        const response = await fetch(`/api/orders?${params.toString()}`, {
          cache: "no-store",
        });
        const json = (await response.json().catch(() => null)) as
          | OrderListResponse
          | { success: false; message?: string }
          | null;

        if (!response.ok || !json || !json.success) {
          setError(
            (json && !json.success ? json.message : null) ||
              "Unable to load your order history."
          );
          return;
        }
        setData(json);
      } catch {
        setError("Could not reach the server to load your orders.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [page, statusFilter]
  );

  useEffect(() => {
    if (authStatus === "authenticated") {
      void loadOrders();
    } else if (authStatus === "unauthenticated") {
      setLoading(false);
      setData(null);
    }
  }, [authStatus, loadOrders]);

  if (authStatus === "loading") {
    return (
      <div className="mx-auto max-w-4xl space-y-5">
        <LoadingSkeleton className="h-10 w-52" />
        <LoadingSkeleton className="h-28 w-full" />
        <LoadingSkeleton className="h-28 w-full" />
      </div>
    );
  }

  if (authStatus !== "authenticated") {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your orders"
          description="Access your real order history, historical snapshots, simulated tracking status, and cancellation controls."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/login?next=/orders" variant="primary" size="md">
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

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
            Order History
          </p>
          <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
            My Orders
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Historical orders placed under your account, newest first. Tracking status is simulated for demo purposes.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          disabled={refreshing}
          onClick={() => void loadOrders({ silent: true })}
          className="shrink-0"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>

      {/* Status filter pills */}
      <div
        role="group"
        aria-label="Filter orders by status"
        className="flex flex-wrap gap-2"
      >
        <button
          type="button"
          onClick={() => {
            setStatusFilter("");
            setPage(1);
          }}
          aria-pressed={statusFilter === ""}
          className={`min-h-[40px] rounded-full border px-4 text-xs font-semibold transition-all ${
            statusFilter === ""
              ? "border-cocoa bg-cocoa text-card shadow-xs"
              : "border-line-strong bg-card text-ink-secondary hover:border-coral/40 hover:bg-coral-soft hover:text-coral-deep"
          }`}
        >
          All orders
        </button>
        {ORDER_STATUS_VALUES.map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => {
              setStatusFilter(st);
              setPage(1);
            }}
            aria-pressed={statusFilter === st}
            className={`min-h-[40px] rounded-full border px-4 text-xs font-semibold transition-all ${
              statusFilter === st
                ? "border-cocoa bg-cocoa text-card shadow-xs"
                : "border-line-strong bg-card text-ink-secondary hover:border-coral/40 hover:bg-coral-soft hover:text-coral-deep"
            }`}
          >
            {getOrderStatusLabel(st)}
          </button>
        ))}
      </div>

      {error ? (
        <ErrorState
          title="Could not load orders"
          description={error}
          action={
            <Button size="sm" variant="secondary" onClick={() => void loadOrders()}>
              Retry
            </Button>
          }
        />
      ) : loading ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="rounded-[var(--radius-md)] border border-line bg-card p-6 space-y-3">
              <LoadingSkeleton className="h-5 w-1/3" />
              <LoadingSkeleton className="h-4 w-1/2" />
              <LoadingSkeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      ) : data && data.orders.length === 0 ? (
        <EmptyState
          icon={<Package className="h-5 w-5" aria-hidden="true" />}
          title={statusFilter ? "No orders with this status" : "No orders yet"}
          description={
            statusFilter
              ? "Try selecting another status filter or viewing all orders."
              : "When you place an order through Checkout with an Order Assurance Passport, it will appear here."
          }
          action={
            statusFilter ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setStatusFilter("");
                  setPage(1);
                }}
              >
                Show all orders
              </Button>
            ) : (
              <ButtonLink href="/restaurants" variant="primary" size="md">
                Browse restaurants
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
            )
          }
        />
      ) : data ? (
        <>
          <p className="text-xs text-ink-muted">
            Showing <strong className="text-ink">{data.count}</strong> of{" "}
            <strong className="text-ink">{data.total}</strong> order{data.total === 1 ? "" : "s"}
          </p>

          <ul className="space-y-4">
            {data.orders.map((order) => {
              const isTerminal =
                order.status.toUpperCase() === "DELIVERED" ||
                order.status.toUpperCase() === "CANCELLED";

              return (
                <li key={order.id}>
                  <Surface
                    tone="card"
                    className="p-5 sm:p-6 transition-shadow duration-150 hover:shadow-[var(--shadow-card)]"
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-xl font-medium text-ink">
                            {order.restaurant?.name ?? "Restaurant order"}
                          </h2>
                          <OrderStatusBadge status={order.status} />
                        </div>
                        <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-secondary">
                          <span className="font-mono text-ink-muted">
                            Ref: {order.id.slice(0, 8)}
                          </span>
                          {order.restaurant?.city ? (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                              {order.restaurant.city}
                            </span>
                          ) : null}
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-sage" aria-hidden="true" />
                            {formatOrderDate(order.createdAt)}
                          </span>
                        </p>
                      </div>

                      <div className="text-left sm:text-right shrink-0">
                        <p className="text-xs text-ink-muted">
                          {order.itemCount} item{order.itemCount === 1 ? "" : "s"}
                        </p>
                        <p className="font-display text-2xl font-medium text-ink">
                          ₹{order.total}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
                      <p className="font-mono text-[11px] text-ink-muted break-all">
                        ID: {order.id}
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {!isTerminal ? (
                          <ButtonLink
                            href={`/orders/${order.id}#tracking`}
                            variant="secondary"
                            size="sm"
                          >
                            Track status
                          </ButtonLink>
                        ) : null}
                        <ButtonLink
                          href={`/orders/${order.id}`}
                          variant="primary"
                          size="sm"
                        >
                          View details
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </ButtonLink>
                      </div>
                    </div>
                  </Surface>
                </li>
              );
            })}
          </ul>

          {data.totalPages > 1 ? (
            <div className="flex items-center justify-between border-t border-line pt-5">
              <Button
                size="sm"
                variant="secondary"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                Previous
              </Button>
              <span className="text-xs font-medium text-ink-secondary">
                Page {data.page} of {data.totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={!data.hasMore}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
