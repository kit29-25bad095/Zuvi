import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { CartView } from "@/components/cart/CartView";

export const metadata = {
  title: "Smart Cart — Zuvi",
};

export default function CartPage() {
  return (
    <AppShell showSectionIndex={false}>
      <CartView />
    </AppShell>
  );
}
