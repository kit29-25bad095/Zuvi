import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { OrderDetailView } from "@/components/orders/OrderDetailView";

export const metadata = {
  title: "Order Details — Zuvi",
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;

  return (
    <AppShell showSectionIndex={false}>
      <OrderDetailView orderId={orderId} />
    </AppShell>
  );
}
