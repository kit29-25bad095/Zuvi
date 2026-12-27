import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { OrdersListView } from "@/components/orders/OrdersListView";

export const metadata = {
  title: "My Orders — Zuvi",
};

export default function OrdersPage() {
  return (
    <AppShell showSectionIndex={false}>
      <OrdersListView />
    </AppShell>
  );
}
