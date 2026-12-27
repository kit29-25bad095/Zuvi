import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { ConstraintLedgerView } from "@/components/account/ConstraintLedgerView";

export const metadata = {
  title: "Preferences & Constraint Ledger — Zuvi",
};

export default function PreferencesPage() {
  return (
    <AppShell showSectionIndex={false}>
      <ConstraintLedgerView />
    </AppShell>
  );
}
