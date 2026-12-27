"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Search,
  Star,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { CatalogFallbackThumb } from "./CatalogFallbackThumb";
import { DishCard } from "./DishCard";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { INPUT_CLASSES } from "@/components/ui/FormField";
import { EmptyState, ErrorState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import {
  formatPriceBand,
  type DishSearchResponse,
  type RestaurantListResponse,
} from "@/lib/schemas/catalog";

type Mode = "restaurants" | "dishes";

export function RestaurantDiscoveryClient() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";

  const [mode, setMode] = useState<Mode>("restaurants");

  // Dynamic facets derived strictly from live Neon API records
  const [cities, setCities] = useState<string[]>([]);
  const [cuisines, setCuisines] = useState<string[]>([]);
  const [totalCatalogueCount, setTotalCatalogueCount] = useState<number | null>(null);

  // Shared filters
  const [q, setQ] = useState(initialQuery);
  const [city, setCity] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [openOnly, setOpenOnly] = useState(false);

  // Restaurant-specific filters
  const [maxPriceBand, setMaxPriceBand] = useState("");
  const [minRating, setMinRating] = useState("");
  const [restaurantSort, setRestaurantSort] = useState("id");
  const [restaurantPage, setRestaurantPage] = useState(1);

  // Dish-specific filters
  const [vegType, setVegType] = useState("");
  const [jainOnly, setJainOnly] = useState(false);
  const [maxDishPrice, setMaxDishPrice] = useState("");
  const [maxSpice, setMaxSpice] = useState("");
  const [excludeAllergen, setExcludeAllergen] = useState("");
  const [hideMissingAllergens, setHideMissingAllergens] = useState(false);
  const [dishSort, setDishSort] = useState("id");
  const [dishPage, setDishPage] = useState(1);

  // Results
  const [restaurantData, setRestaurantData] = useState<RestaurantListResponse | null>(null);
  const [dishData, setDishData] = useState<DishSearchResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Load distinct cities and cuisines from real Neon records (zero hardcoded lists)
  useEffect(() => {
    let cancelled = false;
    async function loadFacets() {
      try {
        const res = await fetch("/api/restaurants?limit=120", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as RestaurantListResponse;
        if (!cancelled && data.success) {
          setTotalCatalogueCount(data.total);
          setCities([...new Set(data.restaurants.map((r) => r.city))].sort());
          setCuisines([...new Set(data.restaurants.map((r) => r.cuisine))].sort());
        }
      } catch {
        // Facets degrade gracefully; primary query handles error UI
      }
    }
    void loadFacets();
    return () => {
      cancelled = true;
    };
  }, []);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(restaurantPage),
        limit: "12",
        sortBy: restaurantSort,
      });
      if (q.trim()) params.set("q", q.trim());
      if (city) params.set("city", city);
      if (cuisine) params.set("cuisine", cuisine);
      if (openOnly) params.set("isOpen", "true");
      if (maxPriceBand) params.set("maxPriceBand", maxPriceBand);
      if (minRating) params.set("minRating", minRating);

      const response = await fetch(`/api/restaurants?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as
        | RestaurantListResponse
        | { success: false; message?: string }
        | null;

      if (!response.ok || !data || !data.success) {
        setError(
          (data && !data.success ? data.message : null) ||
            "Unable to load restaurants from the Commerce API."
        );
        return;
      }
      setRestaurantData(data);
    } catch {
      setError("Could not reach the server to load restaurants.");
    } finally {
      setLoading(false);
    }
  }, [restaurantPage, restaurantSort, q, city, cuisine, openOnly, maxPriceBand, minRating]);

  const loadDishes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(dishPage),
        limit: "24",
        sortBy: dishSort,
      });
      if (q.trim()) params.set("q", q.trim());
      if (city) params.set("city", city);
      if (cuisine) params.set("cuisine", cuisine);
      if (openOnly) params.set("isOpen", "true");
      if (vegType) params.set("vegType", vegType);
      if (jainOnly) params.set("jainFriendly", "true");
      if (maxDishPrice.trim() && /^\d+$/.test(maxDishPrice.trim())) {
        params.set("maxPrice", maxDishPrice.trim());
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

      const response = await fetch(`/api/dishes?${params.toString()}`, {
        cache: "no-store",
      });
      const data = (await response.json().catch(() => null)) as
        | DishSearchResponse
        | { success: false; message?: string }
        | null;

      if (!response.ok || !data || !data.success) {
        setError(
          (data && !data.success ? data.message : null) ||
            "Unable to load dishes from the Commerce API."
        );
        return;
      }
      setDishData(data);
    } catch {
      setError("Could not reach the server to search dishes.");
    } finally {
      setLoading(false);
    }
  }, [
    dishPage,
    dishSort,
    q,
    city,
    cuisine,
    openOnly,
    vegType,
    jainOnly,
    maxDishPrice,
    maxSpice,
    excludeAllergen,
    hideMissingAllergens,
  ]);

  useEffect(() => {
    if (mode === "restaurants") {
      void loadRestaurants();
    } else {
      void loadDishes();
    }
  }, [mode, loadRestaurants, loadDishes]);

  function resetAll() {
    setQ("");
    setCity("");
    setCuisine("");
    setOpenOnly(false);
    setMaxPriceBand("");
    setMinRating("");
    setRestaurantSort("id");
    setRestaurantPage(1);
    setVegType("");
    setJainOnly(false);
    setMaxDishPrice("");
    setMaxSpice("");
    setExcludeAllergen("");
    setHideMissingAllergens(false);
    setDishSort("id");
    setDishPage(1);
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
            Live Catalogue
          </p>
          <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.6rem]">
            Discover kitchens &amp; menus
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary sm:text-[15px]">
            Real records served directly from Neon PostgreSQL through the Zuvi Commerce API and Next.js BFF. Listings use designed cuisine emblems because the dataset does not include restaurant or dish photos.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex rounded-full border border-line-strong bg-surface p-1 shadow-xs">
            <button
              type="button"
              onClick={() => {
                setMode("restaurants");
                setRestaurantPage(1);
              }}
              aria-pressed={mode === "restaurants"}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-all ${
                mode === "restaurants"
                  ? "bg-cocoa text-card shadow-xs"
                  : "text-ink-secondary hover:text-cocoa"
              }`}
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" />
              Restaurants
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("dishes");
                setDishPage(1);
              }}
              aria-pressed={mode === "dishes"}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-sm font-semibold transition-all ${
                mode === "dishes"
                  ? "bg-cocoa text-card shadow-xs"
                  : "text-ink-secondary hover:text-cocoa"
              }`}
            >
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              Dishes
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <Surface tone="sand" className="p-5 sm:p-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.4fr_0.9fr_0.9fr_auto]">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setRestaurantPage(1);
                setDishPage(1);
              }}
              placeholder={
                mode === "restaurants"
                  ? "Search restaurants…"
                  : "Search dishes by name…"
              }
              aria-label={mode === "restaurants" ? "Search restaurants" : "Search dishes"}
              className={`${INPUT_CLASSES} pl-10`}
            />
          </div>

          <select
            value={city}
            onChange={(e) => {
              setCity(e.target.value);
              setRestaurantPage(1);
              setDishPage(1);
            }}
            aria-label="Filter by city"
            className={INPUT_CLASSES}
          >
            <option value="">All cities</option>
            {cities.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={cuisine}
            onChange={(e) => {
              setCuisine(e.target.value);
              setRestaurantPage(1);
              setDishPage(1);
            }}
            aria-label="Filter by cuisine"
            className={INPUT_CLASSES}
          >
            <option value="">All cuisines</option>
            {cuisines.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <Button size="md" variant="ghost" onClick={resetAll}>
            Clear all
          </Button>
        </div>

        {mode === "restaurants" ? (
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={maxPriceBand}
              onChange={(e) => {
                setMaxPriceBand(e.target.value);
                setRestaurantPage(1);
              }}
              aria-label="Maximum price band"
              className="h-[40px] rounded-full border border-line-strong bg-card px-4 py-0 text-xs font-semibold leading-[40px] text-ink focus:border-coral-deep"
            >
              <option value="">Any price band</option>
              <option value="1">Up to ₹ (budget)</option>
              <option value="2">Up to ₹₹ (moderate)</option>
              <option value="3">Up to ₹₹₹</option>
              <option value="4">Up to ₹₹₹₹</option>
            </select>

            <select
              value={minRating}
              onChange={(e) => {
                setMinRating(e.target.value);
                setRestaurantPage(1);
              }}
              aria-label="Minimum rating"
              className="h-[40px] rounded-full border border-line-strong bg-card px-4 py-0 text-xs font-semibold leading-[40px] text-ink focus:border-coral-deep"
            >
              <option value="">Any rating</option>
              <option value="4.5">★ 4.5+</option>
              <option value="4">★ 4.0+</option>
              <option value="3.5">★ 3.5+</option>
            </select>

            <select
              value={restaurantSort}
              onChange={(e) => {
                setRestaurantSort(e.target.value);
                setRestaurantPage(1);
              }}
              aria-label="Sort restaurants"
              className="h-[40px] rounded-full border border-line-strong bg-card px-4 py-0 text-xs font-semibold leading-[40px] text-ink focus:border-coral-deep"
            >
              <option value="id">Sort: Default (ID)</option>
              <option value="rating">Sort: Rating (high → low)</option>
              <option value="name">Sort: Name (A–Z)</option>
              <option value="priceBand">Sort: Price band</option>
            </select>

            <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={openOnly}
                onChange={(e) => {
                  setOpenOnly(e.target.checked);
                  setRestaurantPage(1);
                }}
                className="h-4 w-4 accent-coral-deep"
              />
              Open now only
            </label>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <select
                value={vegType}
                onChange={(e) => {
                  setVegType(e.target.value);
                  setDishPage(1);
                }}
                aria-label="Filter dishes by veg type"
                className={INPUT_CLASSES}
              >
                <option value="">All types</option>
                <option value="veg">Vegetarian only</option>
                <option value="egg">Eggetarian</option>
                <option value="nonveg">Non-vegetarian</option>
              </select>

              <input
                type="number"
                min={0}
                step={10}
                value={maxDishPrice}
                onChange={(e) => {
                  setMaxDishPrice(e.target.value);
                  setDishPage(1);
                }}
                placeholder="Max price (₹)"
                aria-label="Maximum dish price"
                className={INPUT_CLASSES}
              />

              <input
                type="text"
                value={excludeAllergen}
                onChange={(e) => {
                  setExcludeAllergen(e.target.value);
                  setDishPage(1);
                }}
                placeholder="Exclude allergens (peanut,dairy)"
                aria-label="Exclude allergens"
                className={INPUT_CLASSES}
              />

              <select
                value={dishSort}
                onChange={(e) => {
                  setDishSort(e.target.value);
                  setDishPage(1);
                }}
                aria-label="Sort dishes"
                className={INPUT_CLASSES}
              >
                <option value="id">Sort: Default (ID)</option>
                <option value="price">Sort: Price (low → high)</option>
                <option value="rating">Sort: Rating (high → low)</option>
                <option value="prepMinutes">Sort: Prep time</option>
                <option value="name">Sort: Name (A–Z)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-ink">
              <select
                value={maxSpice}
                onChange={(e) => {
                  setMaxSpice(e.target.value);
                  setDishPage(1);
                }}
                aria-label="Maximum spice level"
                className="h-[40px] rounded-full border border-line-strong bg-card px-4 py-0 text-xs font-semibold leading-[40px] text-ink focus:border-coral-deep"
              >
                <option value="">Any spice</option>
                <option value="1">≤ 1 Mild</option>
                <option value="2">≤ 2 Medium-mild</option>
                <option value="3">≤ 3 Medium</option>
                <option value="4">≤ 4 Hot</option>
              </select>

              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4">
                <input
                  type="checkbox"
                  checked={openOnly}
                  onChange={(e) => {
                    setOpenOnly(e.target.checked);
                    setDishPage(1);
                  }}
                  className="h-4 w-4 accent-coral-deep"
                />
                Open kitchens only
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4">
                <input
                  type="checkbox"
                  checked={jainOnly}
                  onChange={(e) => {
                    setJainOnly(e.target.checked);
                    setDishPage(1);
                  }}
                  className="h-4 w-4 accent-coral-deep"
                />
                Jain-friendly only
              </label>
              <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-full border border-line-strong bg-card/80 px-4">
                <input
                  type="checkbox"
                  checked={hideMissingAllergens}
                  onChange={(e) => {
                    setHideMissingAllergens(e.target.checked);
                    setDishPage(1);
                  }}
                  className="h-4 w-4 accent-coral-deep"
                />
                Hide missing allergen metadata
              </label>
            </div>
          </div>
        )}
      </Surface>

      {/* Summary & missing allergen notice */}
      {mode === "dishes" && dishData && dishData.metadataSummary.missingAllergenDishes > 0 ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-uncertain-border bg-uncertain-bg px-4 py-3 text-xs text-ink"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-uncertain" aria-hidden="true" />
          <p className="leading-relaxed">
            <strong className="text-uncertain">
              {dishData.metadataSummary.missingAllergenDishes} dishes on this page have missing allergen metadata.
            </strong>{" "}
            Empty allergen lists do NOT prove a dish is allergen-free.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted">
        {mode === "restaurants" && restaurantData ? (
          <p>
            Showing <strong className="text-ink">{restaurantData.count}</strong> of{" "}
            <strong className="text-ink">{restaurantData.total}</strong> matching restaurants
            {totalCatalogueCount !== null && restaurantData.total !== totalCatalogueCount
              ? ` (${totalCatalogueCount} total in Neon)`
              : " from Neon"}
          </p>
        ) : mode === "dishes" && dishData ? (
          <p>
            Showing <strong className="text-ink">{dishData.count}</strong> of{" "}
            <strong className="text-ink">{dishData.total}</strong> matching dishes from Neon
          </p>
        ) : (
          <p>Querying live Commerce API…</p>
        )}
        <p>Sign in to add dishes to your Smart Cart</p>
      </div>

      {/* Results */}
      {error ? (
        <ErrorState
          title="Could not load catalogue"
          description={error}
          action={
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void (mode === "restaurants" ? loadRestaurants() : loadDishes())}
            >
              Retry
            </Button>
          }
        />
      ) : loading ? (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="overflow-hidden rounded-[var(--radius-md)] border border-line bg-card">
              <LoadingSkeleton className="h-16 w-full rounded-none" />
              <div className="p-5 space-y-3">
                <LoadingSkeleton className="h-6 w-2/3" />
                <LoadingSkeleton className="h-4 w-full" />
                <LoadingSkeleton className="h-4 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : mode === "restaurants" && restaurantData ? (
        restaurantData.restaurants.length === 0 ? (
          <EmptyState
            icon={<Store className="h-5 w-5" aria-hidden="true" />}
            title="No restaurants match your filters"
            description="Try clearing a filter or broadening your search term."
            action={
              <Button size="sm" variant="secondary" onClick={resetAll}>
                Clear all filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
              {restaurantData.restaurants.map((restaurant) => (
                <Link
                  key={restaurant.id}
                  href={`/restaurants/${restaurant.id}`}
                  className="group flex flex-col overflow-hidden rounded-[var(--radius-lg)] border border-line bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-coral/40 hover:shadow-[var(--shadow-card)]"
                >
                  <CatalogFallbackThumb label={restaurant.cuisine} code={restaurant.id} />
                  <div className="flex flex-1 flex-col justify-between p-5">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="font-display text-xl font-medium leading-snug text-ink transition-colors group-hover:text-coral-deep">
                          {restaurant.name}
                        </h2>
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-saffron-border bg-saffron-soft px-2.5 py-0.5 text-xs font-bold text-saffron-ink">
                          <Star
                            className="h-3.5 w-3.5 fill-saffron text-saffron-ink"
                            aria-hidden="true"
                          />
                          {restaurant.rating.toFixed(1)}
                        </span>
                      </div>

                      {/* Plain React text node only — untrusted catalogue descriptions are never parsed as HTML/markdown. */}
                      <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-secondary">
                        {restaurant.description}
                      </p>
                    </div>

                    <div className="mt-4 space-y-3 border-t border-line pt-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-ink-muted">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-coral-deep" aria-hidden="true" />
                          {restaurant.city}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-coral-deep" aria-hidden="true" />
                          {restaurant.openHours}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Badge variant={restaurant.isOpen ? "pass" : "block"}>
                            {restaurant.isOpen ? "Open" : "Closed"}
                          </Badge>
                          <span className="text-xs font-semibold text-ink-secondary">
                            {formatPriceBand(restaurant.priceBand)}
                          </span>
                        </div>
                        <span className="text-xs font-semibold text-coral-deep underline-offset-4 group-hover:underline">
                          View menu →
                        </span>
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>

            {restaurantData.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-line pt-5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={restaurantPage <= 1}
                  onClick={() => setRestaurantPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <span className="text-xs font-medium text-ink-secondary">
                  Page {restaurantData.page} of {restaurantData.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!restaurantData.hasMore}
                  onClick={() => setRestaurantPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </>
        )
      ) : mode === "dishes" && dishData ? (
        dishData.dishes.length === 0 ? (
          <EmptyState
            icon={<UtensilsCrossed className="h-5 w-5" aria-hidden="true" />}
            title="No dishes match your filters"
            description="Try removing an allergen filter, raising max price, or clearing search terms."
            action={
              <Button size="sm" variant="secondary" onClick={resetAll}>
                Clear all filters
              </Button>
            }
          />
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {dishData.dishes.map((dish) => (
                <DishCard key={dish.id} dish={dish} restaurant={dish.restaurant} />
              ))}
            </div>

            {dishData.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-line pt-5">
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={dishPage <= 1}
                  onClick={() => setDishPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Previous
                </Button>
                <span className="text-xs font-medium text-ink-secondary">
                  Page {dishData.page} of {dishData.totalPages}
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!dishData.hasMore}
                  onClick={() => setDishPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            ) : null}
          </>
        )
      ) : null}
    </div>
  );
}
