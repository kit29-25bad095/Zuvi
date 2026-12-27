import React from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, Clock, Flame, Plus, Star } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import type { DishRecord, RestaurantSummary } from "@/lib/schemas/catalog";

function VegIndicator({ vegType }: { vegType: string }) {
  const normalized = vegType.toLowerCase();
  const isVeg = normalized === "veg";
  const isEgg = normalized === "egg";

  const borderClass = isVeg
    ? "border-pass"
    : isEgg
      ? "border-uncertain"
      : "border-block";
  const dotClass = isVeg ? "bg-pass" : isEgg ? "bg-uncertain" : "bg-block";
  const label = isVeg ? "Veg" : isEgg ? "Egg" : "Non-veg";

  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
      <span
        aria-hidden="true"
        className={`flex h-3.5 w-3.5 items-center justify-center rounded-[2px] border ${borderClass}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
      </span>
      {label}
    </span>
  );
}

interface DishCardProps {
  dish: DishRecord;
  restaurant?: RestaurantSummary;
  onInspect?: (dish: DishRecord) => void;
  onAddToCart?: (dish: DishRecord) => void;
  addingDishId?: string | null;
}

export function DishCard({
  dish,
  restaurant,
  onInspect,
  onAddToCart,
  addingDishId,
}: DishCardProps) {
  const isMissingAllergens = dish.allergenMetadataStatus === "MISSING";
  const isAdding = addingDishId === dish.id;

  return (
    <article className="group flex flex-col justify-between rounded-[var(--radius-lg)] border border-line bg-card p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-coral/35 hover:shadow-[var(--shadow-card)]">
      <div>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <VegIndicator vegType={dish.vegType} />
            {dish.jainFriendly ? <Badge variant="coral">Jain</Badge> : null}
          </div>
          <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
            {dish.id}
          </span>
        </div>

        <h3 className="mt-3 font-display text-lg font-medium leading-snug text-ink transition-colors group-hover:text-coral-deep">
          {dish.name}
        </h3>

        {restaurant ? (
          <p className="mt-1 text-xs text-ink-secondary">
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="font-semibold text-cocoa underline-offset-4 hover:text-coral-deep hover:underline"
            >
              {restaurant.name}
            </Link>{" "}
            · {restaurant.city} · {restaurant.cuisine}
          </p>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1 rounded-full bg-saffron-soft px-2 py-0.5 font-semibold text-saffron-ink">
            <Star className="h-3.5 w-3.5 fill-saffron text-saffron-ink" aria-hidden="true" />
            {dish.rating.toFixed(1)}
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            {dish.prepMinutes} min
          </span>
          <span
            className="inline-flex items-center gap-1 font-medium"
            aria-label={`Spice level ${dish.spiceLevel} out of 5`}
          >
            <Flame className="h-3.5 w-3.5 text-coral" aria-hidden="true" />
            Spice {dish.spiceLevel}/5
          </span>
        </div>

        <div className="mt-3.5">
          {isMissingAllergens ? (
            <div className="inline-flex items-start gap-2 rounded-[var(--radius-sm)] border border-uncertain-border bg-uncertain-bg px-3 py-2 text-[11px] leading-snug text-saffron-ink">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                <strong>Allergen metadata missing</strong> — not proof of allergen-free
              </span>
            </div>
          ) : (
            <div className="inline-flex items-start gap-2 rounded-[var(--radius-sm)] border border-line bg-ivory/80 px-3 py-2 text-[11px] leading-snug text-ink-secondary">
              <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pass" aria-hidden="true" />
              <span>
                <strong className="text-ink">Declared allergens:</strong>{" "}
                {dish.allergens.join(", ")}
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3.5">
        <p className="font-display text-xl font-semibold tracking-tight text-cocoa">₹{dish.price}</p>
        <div className="flex items-center gap-2">
          {onInspect ? (
            <button
              type="button"
              onClick={() => onInspect(dish)}
              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-ink-secondary transition-colors hover:bg-surface hover:text-cocoa"
            >
              Details
            </button>
          ) : null}
          {onAddToCart ? (
            <button
              type="button"
              disabled={isAdding}
              onClick={() => onAddToCart(dish)}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-coral-deep px-4 text-xs font-semibold text-card shadow-[var(--shadow-soft)] transition-all hover:bg-coral-hover disabled:opacity-55"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              {isAdding ? "Adding…" : "Add"}
            </button>
          ) : restaurant ? (
            <Link
              href={`/restaurants/${restaurant.id}`}
              className="inline-flex min-h-[44px] items-center rounded-full px-3 text-xs font-semibold text-coral-deep underline-offset-4 hover:bg-coral-soft hover:underline"
            >
              Open menu →
            </Link>
          ) : null}
        </div>
      </div>
    </article>
  );
}
