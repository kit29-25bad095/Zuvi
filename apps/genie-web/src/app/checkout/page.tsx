import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { CheckoutView } from "@/components/checkout/CheckoutView";

export const metadata = {
  title: "Order Preview & Assurance — Zuvi",
};

export default function CheckoutPage() {
  return (
    <AppShell showSectionIndex={false}>
      <CheckoutView />
    </AppShell>
  );
}
