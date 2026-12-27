import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { RestaurantDetailClient } from "@/components/catalog/RestaurantDetailClient";

export const metadata = {
  title: "Restaurant Menu — Zuvi",
};

export default async function RestaurantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <AppShell showSectionIndex={false}>
      <RestaurantDetailClient restaurantId={id} />
    </AppShell>
  );
}
