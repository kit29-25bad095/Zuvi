import React, { Suspense } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RestaurantDiscoveryClient } from "@/components/catalog/RestaurantDiscoveryClient";
import { LoadingSkeleton } from "@/components/ui/States";

export const metadata = {
  title: "Discover Restaurants & Menus — Zuvi",
};

export default function RestaurantsPage() {
  return (
    <AppShell showSectionIndex={false}>
      <Suspense
        fallback={
          <div className="space-y-6">
            <LoadingSkeleton className="h-10 w-72" />
            <LoadingSkeleton className="h-24 w-full" />
            <div className="grid gap-5 md:grid-cols-3">
              <LoadingSkeleton className="h-52 w-full" />
              <LoadingSkeleton className="h-52 w-full" />
              <LoadingSkeleton className="h-52 w-full" />
            </div>
          </div>
        }
      >
        <RestaurantDiscoveryClient />
      </Suspense>
    </AppShell>
  );
}
