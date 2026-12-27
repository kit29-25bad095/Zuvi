"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Clock,
  MapPin,
  Plus,
  Search,
  ShoppingBag,
  Star,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/cart/CartProvider";
import { CatalogFallbackThumb } from "./CatalogFallbackThumb";
import { DishCard } from "./DishCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import {
  formatPriceBand,
  type DishRecord,
  type MenuResponse,
  type RestaurantRecord,
} from "@/lib/schemas/catalog";

interface RestaurantDetailClientProps {
  restaurantId: string;
}

export function RestaurantDetailClient({ restaurantId }: RestaurantDetailClientProps) {
  const router = useRouter();
  const { status: authStatus } = useAuth();
  const { addItem, clearCart, itemCount } = useCart();

  const [restaurant, setRestaurant] = useState<RestaurantRecord | null>(null);
  const [menu, setMenu] = useState<MenuResponse | null>(null);
  const [loadingRestaurant, setLoadingRestaurant] = useState(true);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDish, setSelectedDish] = useState<DishRecord | null>(null);
  const [addingDishId, setAddingDishId] = useState<string | null>(null);
  const [cartBanner, setCartBanner] = useState<{
    tone: "success" | "warning" | "error";
    title?: string;
    message: string;
  } | null>(null);
  const [mismatchDish, setMismatchDish] = useState<{
    dish: DishRecord;
    message: string;
  } | null>(null);
  const [replacingCart, setReplacingCart] = useState(false);

  // Dish filters
  const [q, setQ] = useState("");
  const [vegType, setVegType] = useState("");
  const [jainOnly, setJainOnly] = useState(false);
  const [maxPrice, setMaxPrice] = useState("");
  const [maxSpice, setMaxSpice] = useState("");
  const [excludeAllergen, setExcludeAllergen] = useState("");
  const [hideMissingAllergens, setHideMissingAllergens] = useState(false);
  const [sortBy, setSortBy] = useState("id");

  const loadRestaurant = useCallback(async () => {
    setLoadingRestaurant(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}`,
        { cache: "no-store" }
      );
      const data = (await response.json().catch(() => null)) as
        | { success: true; restaurant: RestaurantRecord }
        | { success: false; message?: string }
        | null;

      if (!response.ok || !data || !data.success) {
        setError(
          (data && !data.success ? data.message : null) ||
            "Restaurant could not be loaded."
        );
        return;
      }
      setRestaurant(data.restaurant);
    } catch {
      setError("Could not reach the server to load this restaurant.");
    } finally {
      setLoadingRestaurant(false);
    }
  }, [restaurantId]);

  const loadMenu = useCallback(async () => {
    setLoadingMenu(true);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (vegType) params.set("vegType", vegType);
      if (jainOnly) params.set("jainFriendly", "true");
      if (maxPrice.trim() && /^\d+$/.test(maxPrice.trim())) {
        params.set("maxPrice", maxPrice.trim());
      }
      if (maxSpice !== "") params.set("maxSpice", maxSpice);
      if (excludeAllergen.trim()) {
        const cleaned = excludeAllergen
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter((s) => /^[a-z_]+$/.test(s))
          .join(",");
        if (cleaned) params.set("excludeAllergen", cleaned);
      }
      if (hideMissingAllergens) params.set("includeUnknownAllergens", "false");
      if (sortBy) params.set("sortBy", sortBy);

      const qs = params.toString();
      const response = await fetch(
        `/api/restaurants/${encodeURIComponent(restaurantId)}/menu${qs ? `?${qs}` : ""}`,
        { cache: "no-store" }
      );
      const data = (await response.json().catch(() => null)) as
        | MenuResponse
        | { success: false; message?: string }
        | null;

      if (!response.ok || !data || !data.success) {
        setError(
          (data && !data.success ? data.message : null) ||
            "Unable to load this restaurant menu."
        );
        return;
      }
      setMenu(data);
    } catch {
      setError("Could not reach the server to load this menu.");
    } finally {
      setLoadingMenu(false);
    }
  }, [
    restaurantId,
    q,
    vegType,
    jainOnly,
    maxPrice,
    maxSpice,
    excludeAllergen,
    hideMissingAllergens,
    sortBy,
  ]);

  useEffect(() => {
    void loadRestaurant();
  }, [loadRestaurant]);

  useEffect(() => {
    void loadMenu();
  }, [loadMenu]);

  useEffect(() => {
    if (!selectedDish) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedDish(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedDish]);

  async function handleAddToCart(dish: DishRecord) {
    if (authStatus !== "authenticated") {
      router.push(`/login?next=${encodeURIComponent(`/restaurants/${restaurantId}`)}`);
      return;
    }

    setAddingDishId(dish.id);
    setCartBanner(null);
    const result = await addItem(dish.id, 1);
    setAddingDishId(null);

    if (result.ok) {
      setCartBanner({
        tone: "success",
        message: `Added "${dish.name}" to your cart (verified against your dietary & allergen profile).`,
      });
      return;
    }

    if (result.status === 409 && result.errorCode === "RESTAURANT_MISMATCH") {
      setMismatchDish({
        dish,
        message:
          result.message ||
          "Your cart contains dishes from another restaurant. Clear your cart first to add from this kitchen.",
      });
      return;
    }

    const isUncertain = result.errorCode === "UNCERTAIN_ALLERGEN_METADATA";
    setCartBanner({
      tone: isUncertain ? "warning" : "error",
      title: result.errorCode ?? "Could not add dish",
      message: result.message || "This dish could not be added to your cart.",
    });
  }

  async function handleReplaceCartAndAdd() {
    if (!mismatchDish) return;
    setReplacingCart(true);
    const cleared = await clearCart();
    if (!cleared.ok) {
      setReplacingCart(false);
      setMismatchDish(null);
      setCartBanner({
        tone: "error",
        message: cleared.message || "Could not clear your existing cart.",
      });
      return;
    }
    const targetDish = mismatchDish.dish;
    const added = await addItem(targetDish.id, 1);
    setReplacingCart(false);
    setMismatchDish(null);
    if (added.ok) {
      setCartBanner({
        tone: "success",
        message: `Cart replaced and "${targetDish.name}" added.`,
      });
    } else {
      setCartBanner({
        tone: added.errorCode === "UNCERTAIN_ALLERGEN_METADATA" ? "warning" : "error",
        title: added.errorCode ?? "Could not add dish",
        message: added.message || "Dish could not be added after clearing cart.",
      });
    }
  }

  function resetFilters() {
    setQ("");
    setVegType("");
    setJainOnly(false);
    setMaxPrice("");
    setMaxSpice("");
    setExcludeAllergen("");
    setHideMissingAllergens(false);
    setSortBy("id");
  }

  return (
    <div className="space-y-8">
      <Link
        href="/restaurants"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-ink-secondary transition-colors hover:bg-surface hover:text-coral-deep"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to restaurants
      </Link>

      {error && !restaurant ? (
        <ErrorState
          title="Could not load restaurant"
          description={error}
          action={
            <Button size="sm" variant="secondary" onClick={() => void loadRestaurant()}>
              Retry
            </Button>
          }
        />
      ) : loadingRestaurant ? (
        <Surface tone="card" padded={false} className="overflow-hidden">
          <LoadingSkeleton className="h-20 w-full rounded-none" />
          <div className="p-6 space-y-3">
            <LoadingSkeleton className="h-8 w-1/2" />
            <LoadingSkeleton className="h-4 w-3/4" />
          </div>
        </Surface>
      ) : restaurant ? (
        <Surface tone="card" padded={false} className="overflow-hidden border-line-strong">
          <CatalogFallbackThumb label={restaurant.cuisine} code={restaurant.id} />
          <div className="p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={restaurant.isOpen ? "pass" : "block"}>
                    {restaurant.isOpen ? "Open now" : "Closed"}
                  </Badge>
                  <Badge variant="neutral">{formatPriceBand(restaurant.priceBand)}</Badge>
                </div>
                <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
                  {restaurant.name}
                </h1>
              </div>

              <div className="inline-flex items-center gap-1.5 rounded-full border border-saffron-border bg-saffron-soft px-3.5 py-1.5 text-sm font-bold text-saffron-ink">
                <Star className="h-4 w-4 fill-saffron text-saffron-ink" aria-hidden="true" />
                {restaurant.rating.toFixed(1)}
              </div>
            </div>

            {/* Rendered strictly as plain React text (never HTML/markdown) because catalogue descriptions are untrusted data. */}
            <p className="mt-3 max-w-3xl text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
              {restaurant.description}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-coral-deep" aria-hidden="true" />
                {restaurant.city} ({restaurant.lat.toFixed(4)}, {restaurant.lng.toFixed(4)})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 text-coral-deep" aria-hidden="true" />
                Hours: {restaurant.openHours}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <UtensilsCrossed className="h-3.5 w-3.5 text-coral-deep" aria-hidden="true" />
                Cuisine: {restaurant.cuisine}
              </span>
            </div>
          </div>
        </Surface>
      ) : null}

      {/* Allergen safety notice for missing metadata */}
      {menu && menu.metadataSummary.missingAllergenDishes > 0 ? (
        <div
          role="status"
          className="flex items-start gap-3 rounded-[var(--radius-md)] border border-uncertain-border bg-uncertain-bg px-4 py-3.5 text-sm"
        >
          <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-saffron-ink" aria-hidden="true" />
          <div className="text-ink">
            <p className="font-semibold text-saffron-ink">
              {menu.metadataSummary.missingAllergenDishes} of {menu.total} shown dishes have missing allergen metadata
            </p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink-secondary">
              {menu.allergenSafetyNote ||
                "Empty allergen lists do NOT prove a dish is allergen-free. Treat unverified dishes as uncertain."}
            </p>
          </div>
        </div>
      ) : null}

      {/* Menu Filters */}
      <Surface tone="sand" className="p-5 sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search dishes…"
              aria-label="Search dishes in this menu"
              className={`${INPUT_CLASSES} pl-10`}
            />
          </div>

          <select
            value={vegType}
            onChange={(e) => setVegType(e.target.value)}
            aria-label="Filter by veg type"
            className={INPUT_CLASSES}
          >
            <option value="">All types (veg / egg / non-veg)</option>
            <option value="veg">Vegetarian only</option>
            <option value="egg">Eggetarian</option>
            <option value="nonveg">Non-vegetarian</option>
          </select>

          <input
            type="number"
            min={0}
            step={10}
            value={maxPrice}
            onChange={(e) => setMaxPrice(e.target.value)}
            placeholder="Max price (₹)"
            aria-label="Maximum dish price"
            className={INPUT_CLASSES}
          />

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort menu dishes"
            className={INPUT_CLASSES}
          >
            <option value="id">Sort: Default (ID)</option>
            <option value="price">Sort: Price (low → high)</option>
            <option value="rating">Sort: Rating (high → low)</option>
            <option value="prepMinutes">Sort: Prep time</option>
            <option value="spiceLevel">Sort: Spice level</option>
            <option value="name">Sort: Name (A–Z)</option>
          </select>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-center">
          <input
            type="text"
            value={excludeAllergen}
            onChange={(e) => setExcludeAllergen(e.target.value)}
            placeholder="Exclude allergens (e.g., peanut,dairy)"
            aria-label="Exclude allergens"
            className={INPUT_CLASSES}
          />

          <select
            value={maxSpice}
            onChange={(e) => setMaxSpice(e.target.value)}
            aria-label="Maximum spice level"
            className={INPUT_CLASSES}
          >
            <option value="">Any spice level</option>
            <option value="0">0 — Mildest</option>
            <option value="1">≤ 1 — Mild</option>
            <option value="2">≤ 2 — Medium-mild</option>
            <option value="3">≤ 3 — Medium</option>
            <option value="4">≤ 4 — Hot</option>
          </select>

          <Button size="md" variant="ghost" onClick={resetFilters}>
            Reset filters
          </Button>
        </div>

        <div className="mt-3.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-ink">
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4">
            <input
              type="checkbox"
              checked={jainOnly}
              onChange={(e) => setJainOnly(e.target.checked)}
              className="h-4 w-4 accent-coral-deep"
            />
            Jain-friendly only
          </label>
          <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4">
            <input
              type="checkbox"
              checked={hideMissingAllergens}
              onChange={(e) => setHideMissingAllergens(e.target.checked)}
              className="h-4 w-4 accent-coral-deep"
            />
            Hide dishes with missing allergen metadata
          </label>
        </div>
      </Surface>

      {cartBanner ? (
        <InlineBanner
          tone={cartBanner.tone}
          title={cartBanner.title}
          message={cartBanner.message}
          onDismiss={() => setCartBanner(null)}
        />
      ) : null}

      {/* Menu heading + grid */}
      <section aria-labelledby="menu-heading">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="menu-heading" className="font-display text-2xl font-medium text-ink">
              Menu
            </h2>
            {menu ? (
              <p className="mt-0.5 text-xs text-ink-muted">
                Showing {menu.count} dish{menu.count === 1 ? "" : "es"} from Neon (
                {menu.metadataSummary.declaredAllergenDishes} declared allergen metadata ·{" "}
                {menu.metadataSummary.missingAllergenDishes} missing)
              </p>
            ) : null}
          </div>
          {authStatus === "authenticated" && itemCount > 0 ? (
            <Link
              href="/cart"
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-cocoa px-4 text-xs font-semibold text-card shadow-[var(--shadow-soft)] transition-colors hover:bg-cocoa-hover"
            >
              <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
              View cart ({itemCount}) →
            </Link>
          ) : (
            <p className="text-xs text-ink-muted">
              {authStatus === "authenticated"
                ? "Backend validates diet & allergens on add"
                : "Sign in to add dishes to your Smart Cart"}
            </p>
          )}
        </div>

        {loadingMenu ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="rounded-[var(--radius-md)] border border-line bg-card p-5 space-y-3">
                <LoadingSkeleton className="h-4 w-1/3" />
                <LoadingSkeleton className="h-6 w-2/3" />
                <LoadingSkeleton className="h-4 w-full" />
              </div>
            ))}
          </div>
        ) : menu && menu.dishes.length === 0 ? (
          <EmptyState
            icon={<UtensilsCrossed className="h-5 w-5" aria-hidden="true" />}
            title="No dishes match these filters"
            description="Try clearing a filter or broadening your search term to see all available dishes."
            action={
              <Button size="sm" variant="secondary" onClick={resetFilters}>
                Clear filters
              </Button>
            }
          />
        ) : menu ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {menu.dishes.map((dish) => (
              <DishCard
                key={dish.id}
                dish={dish}
                onInspect={setSelectedDish}
                onAddToCart={(d) => void handleAddToCart(d)}
                addingDishId={addingDishId}
              />
            ))}
          </div>
        ) : null}
      </section>

      {/* Dish detail modal */}
      {selectedDish ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink/45 p-4 backdrop-blur-[1px]"
          role="presentation"
          onClick={() => setSelectedDish(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="dish-detail-title"
            className="w-full max-w-md rounded-[var(--radius-lg)] border-2 border-line-strong bg-card p-6 shadow-[var(--shadow-card)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-block rounded-full bg-surface px-2.5 py-0.5 font-mono text-[11px] font-medium text-ink-muted">
                  {selectedDish.id}
                </span>
                <h3
                  id="dish-detail-title"
                  className="mt-2 font-display text-2xl font-medium text-ink"
                >
                  {selectedDish.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDish(null)}
                aria-label="Close dish details"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-cocoa"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-[var(--radius-md)] border border-line bg-ivory p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Price</dt>
                <dd className="mt-0.5 font-display text-lg font-semibold text-cocoa">₹{selectedDish.price}</dd>
              </div>
              <div className="rounded-[var(--radius-md)] border border-line bg-ivory p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Prep time</dt>
                <dd className="mt-0.5 font-semibold text-ink">{selectedDish.prepMinutes} min</dd>
              </div>
              <div className="rounded-[var(--radius-md)] border border-line bg-ivory p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Type</dt>
                <dd className="mt-0.5 capitalize font-semibold text-ink">
                  {selectedDish.vegType}
                  {selectedDish.jainFriendly ? " · Jain" : ""}
                </dd>
              </div>
              <div className="rounded-[var(--radius-md)] border border-line bg-ivory p-3.5">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">Spice &amp; rating</dt>
                <dd className="mt-0.5 font-semibold text-ink">
                  {selectedDish.spiceLevel}/5 · ★ {selectedDish.rating.toFixed(1)}
                </dd>
              </div>
            </dl>

            <div className="mt-4 rounded-[var(--radius-md)] border border-line bg-surface/65 p-3.5 text-xs leading-relaxed">
              <p className="font-semibold text-ink">
                Allergen metadata status: {selectedDish.allergenMetadataStatus}
              </p>
              {selectedDish.allergenMetadataStatus === "MISSING" ? (
                <p className="mt-1 font-medium text-saffron-ink">
                  Empty allergen list does NOT prove this dish is allergen-free. Review carefully before ordering.
                </p>
              ) : (
                <p className="mt-1 text-ink-secondary">
                  Declared allergens: {selectedDish.allergens.join(", ")}
                </p>
              )}
            </div>

            <div className="mt-5 flex items-center justify-between gap-3">
              <p className="text-xs text-ink-muted">
                Real Neon PostgreSQL dish record.
              </p>
              <Button
                size="md"
                disabled={addingDishId === selectedDish.id}
                onClick={() => {
                  const target = selectedDish;
                  setSelectedDish(null);
                  void handleAddToCart(target);
                }}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {authStatus === "authenticated" ? "Add to cart" : "Sign in to add"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={mismatchDish !== null}
        title="Replace items from another restaurant?"
        description={mismatchDish?.message ?? ""}
        confirmLabel="Clear cart & add dish"
        tone="warning"
        busy={replacingCart}
        onCancel={() => setMismatchDish(null)}
        onConfirm={() => void handleReplaceCartAndAdd()}
      />
    </div>
  );
}
