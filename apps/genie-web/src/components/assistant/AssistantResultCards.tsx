"use client";

import React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Lock,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Star,
  Store,
  Truck,
  UtensilsCrossed,
} from "lucide-react";
import { Badge, StatusIndicator } from "@/components/ui/Badge";
import type { AssistantCard } from "@/lib/assistant/schemas";

export function AssistantResultCards({ cards }: { cards: readonly AssistantCard[] }) {
  if (cards.length === 0) return null;

  return (
    <div className="mt-3 min-w-0 max-w-full space-y-3 overflow-hidden" aria-label="Verified backend results">
      {cards.map((card, index) => {
        if (card.kind === "restaurants") {
          return (
            <div
              key={`restaurants-${index}`}
              className="min-w-0 overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-ivory p-3.5 sm:p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified Restaurants ({card.restaurants.length} of {card.total})
                </span>
                <span className="text-[11px] text-ink-muted">via search_restaurants</span>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {card.restaurants.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-col justify-between rounded-[var(--radius-md)] border border-line bg-card p-3.5 transition-shadow hover:shadow-[var(--shadow-soft)]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">{r.name}</p>
                            <p className="text-xs text-ink-secondary">
                              {r.cuisine} · {r.city}
                            </p>
                          </div>
                          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-saffron-soft px-2 py-0.5 text-xs font-bold text-saffron-ink">
                            <Star className="h-3 w-3 fill-saffron text-saffron-ink" aria-hidden="true" />
                            {r.rating.toFixed(1)}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <Badge variant={r.isOpen ? "pass" : "neutral"}>
                            {r.isOpen ? "Open" : "Closed"}
                          </Badge>
                          <Badge variant="neutral">{"₹".repeat(Math.min(4, Math.max(1, r.priceBand)))}</Badge>
                          {r.hasPromptInjectionWarning ? (
                            <Badge variant="uncertain">Untrusted text flagged</Badge>
                          ) : null}
                        </div>
                      </div>
                      <Link
                        href={r.href}
                        className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-coral-deep hover:underline"
                      >
                        View restaurant
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                ))}
              </div>
            </div>
          );
        }

        if (card.kind === "menu") {
          return (
            <div
              key={`menu-${index}`}
              className="min-w-0 overflow-hidden rounded-[var(--radius-md)] border border-line-strong bg-ivory p-3.5 sm:p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                    <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                    Menu · {card.restaurant.name}
                  </span>
                  <Link
                    href={card.restaurant.href}
                    className="text-xs font-medium text-forest hover:underline"
                  >
                    Open full menu
                  </Link>
                </div>
                <span className="text-[11px] text-ink-muted">via get_menu</span>
              </div>

              {card.hasMissingAllergenMetadata ? (
                <div className="mb-3 flex items-start gap-2 rounded-[var(--radius-sm)] border border-uncertain-border bg-uncertain-bg px-3 py-2 text-xs text-uncertain">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {card.safetyNote ??
                      "Missing allergen metadata does NOT prove a dish is allergen-free."}
                  </span>
                </div>
              ) : null}

              <div className="space-y-2">
                {card.dishes.map((dish) => (
                  <div
                    key={dish.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-[var(--radius-sm)] border border-line bg-card px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink">
                        {dish.name}{" "}
                        <span className="font-mono text-[11px] font-normal text-ink-muted">
                          ({dish.id})
                        </span>
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                        <Badge variant={dish.vegType === "veg" ? "pass" : "neutral"}>
                          {dish.vegType}
                        </Badge>
                        {dish.jainFriendly ? <Badge variant="pass">Jain-friendly</Badge> : null}
                        <Badge variant="neutral">Spice {dish.spiceLevel}/5</Badge>
                        {dish.allergenMetadataStatus === "MISSING" ? (
                          <Badge variant="uncertain">Allergens: unknown</Badge>
                        ) : dish.allergens.length > 0 ? (
                          <Badge variant="block">
                            Allergens: {dish.allergens.join(", ")}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">No allergens declared</Badge>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-ink">₹{dish.price}</p>
                      <p className="text-[11px] text-ink-muted">{dish.prepMinutes} min prep</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }

        if (card.kind === "cart") {
          return (
            <div
              key={`cart-${index}`}
              className="rounded-[var(--radius-md)] border border-line-strong bg-ivory p-4"
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                  <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
                  Verified Cart Summary
                </span>
                <Link
                  href={card.href}
                  className="inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline"
                >
                  Open cart
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              {card.items.length === 0 ? (
                <p className="text-sm text-ink-secondary">Your cart is currently empty.</p>
              ) : (
                <>
                  {card.restaurant ? (
                    <p className="mb-2 text-xs text-ink-secondary">
                      From{" "}
                      <Link href={card.restaurant.href} className="font-medium text-forest hover:underline">
                        {card.restaurant.name}
                      </Link>
                    </p>
                  ) : null}
                  <ul className="divide-y divide-line rounded-[var(--radius-sm)] border border-line bg-card px-3">
                    {card.items.map((item) => (
                      <li
                        key={item.dishId}
                        className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-ink">
                            {item.quantity}× {item.name}
                          </span>
                          {item.allergenMetadataStatus === "MISSING" ? (
                            <span className="ml-2 inline-block rounded bg-uncertain-bg px-1.5 py-0.5 text-[10px] font-medium text-uncertain">
                              Allergens unknown
                            </span>
                          ) : null}
                        </div>
                        <span className="shrink-0 font-medium text-ink">₹{item.lineTotal}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2.5 flex items-center justify-between text-sm">
                    <span className="text-ink-secondary">
                      Backend subtotal ({card.itemCount} item{card.itemCount === 1 ? "" : "s"})
                    </span>
                    <span className="font-semibold text-ink">₹{card.subtotal}</span>
                  </div>
                </>
              )}
            </div>
          );
        }

        if (card.kind === "order_preview") {
          const tone =
            card.overallStatus === "PASS"
              ? "border-pass-border bg-pass-bg/60"
              : card.overallStatus === "UNCERTAIN"
                ? "border-uncertain-border bg-uncertain-bg/70"
                : "border-block-border bg-block-bg/70";
          return (
            <div
              key={`preview-${index}`}
              className={`min-w-0 overflow-hidden break-words rounded-[var(--radius-md)] border p-3.5 sm:p-4 ${tone}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  {card.overallStatus === "PASS" ? (
                    <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-pass" aria-hidden="true" />
                  ) : card.overallStatus === "UNCERTAIN" ? (
                    <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-uncertain" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-block" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-secondary">
                      Order Assurance Passport (OAP)
                    </p>
                    <p className="text-sm font-semibold text-ink">
                      {card.overallStatus === "PASS"
                        ? "Passed deterministic backend checks"
                        : card.overallStatus === "UNCERTAIN"
                          ? "Held — uncertain safety metadata"
                          : "Blocked — resolve issues before checkout"}
                    </p>
                    {card.passportId ? (
                      <p className="mt-0.5 break-all font-mono text-[11px] text-ink-secondary">
                        ID: {card.passportId}
                      </p>
                    ) : null}
                  </div>
                </div>
                <StatusIndicator status={card.overallStatus} />
              </div>

              {card.total !== null ? (
                <p className="mt-3 text-sm text-ink">
                  Estimated total: <strong>₹{card.total}</strong>
                  {card.estimatedMinutes !== null ? ` · ~${card.estimatedMinutes} min ETA (estimate)` : ""}
                </p>
              ) : null}

              {card.blockingReasons.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs text-block">
                  {card.blockingReasons.map((reason, i) => (
                    <li key={i}>• {reason}</li>
                  ))}
                </ul>
              ) : null}

              {card.uncertaintyReasons.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs text-uncertain">
                  {card.uncertaintyReasons.map((reason, i) => (
                    <li key={i}>• {reason}</li>
                  ))}
                </ul>
              ) : null}

              {card.requiresExtraConfirmation ? (
                <p className="mt-2 text-xs font-medium text-uncertain">
                  Orders above ₹2,000 require an extra explicit confirmation step at checkout.
                </p>
              ) : null}

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-ink/10 pt-3">
                <span className="inline-flex items-center gap-1.5 text-[11px] text-ink-secondary">
                  <Lock className="h-3 w-3 shrink-0" aria-hidden="true" />
                  Final placement requires your explicit approval.
                </span>
                <Link
                  href={card.checkoutHref}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-coral-deep px-4 text-xs font-semibold text-card transition-colors hover:bg-coral-hover"
                >
                  {card.canConfirm ? "Review & confirm at checkout" : "Open checkout details"}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          );
        }

        if (card.kind === "order_tracking") {
          return (
            <div
              key={`tracking-${index}`}
              className="rounded-[var(--radius-md)] border border-line-strong bg-ivory p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-forest">
                  <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulated Order Tracking
                </span>
                <Badge variant="uncertain">Demo simulation — not GPS</Badge>
              </div>
              <p className="mt-2 text-sm font-semibold text-ink">
                Status: {card.status} (Stage {card.stageIndex + 1} of {card.totalStages})
              </p>
              {card.estimatedDeliveryMinutes !== null ? (
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Simulated demo ETA: ~{card.estimatedDeliveryMinutes} min remaining
                </p>
              ) : null}
              <p className="mt-1.5 text-xs text-ink-secondary">{card.note}</p>
              <p className="mt-1 text-xs text-ink-muted">
                {card.canCancel
                  ? "Cancellation appears eligible — open order details to cancel explicitly."
                  : card.cancellationPolicy}
              </p>
              <Link
                href={card.href}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-forest hover:underline"
              >
                Open order details
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          );
        }

        // approval_gate
        return (
          <div
            key={`gate-${index}`}
            className="rounded-[var(--radius-md)] border border-coral/35 bg-coral-soft p-4"
          >
            <div className="flex items-start gap-2.5">
              <Lock className="mt-0.5 h-5 w-5 shrink-0 text-coral-deep" aria-hidden="true" />
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-coral-deep">
                  Human Approval Boundary · {card.restrictedTool} blocked
                </p>
                <p className="mt-0.5 text-sm font-semibold text-ink">{card.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                  {card.explanation}
                </p>
                <Link
                  href={card.actionHref}
                  className="mt-3 inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-cocoa px-4 text-xs font-semibold text-card transition-colors hover:bg-cocoa-hover"
                >
                  {card.actionLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
