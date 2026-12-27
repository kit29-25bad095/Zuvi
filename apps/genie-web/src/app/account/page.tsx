import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AccountDashboard } from "@/components/account/AccountDashboard";

export const metadata = {
  title: "Account — Zuvi",
};

export default function AccountPage() {
  return (
    <AppShell showSectionIndex={false}>
      <AccountDashboard />
    </AppShell>
  );
}
