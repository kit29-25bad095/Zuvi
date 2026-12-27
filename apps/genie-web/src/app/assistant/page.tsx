import type { Metadata } from "next";
import { AssistantView } from "@/components/assistant/AssistantView";
import { AppShell } from "@/components/layout/AppShell";

export const metadata: Metadata = {
  title: "Ask Zuvi — Conversational Ordering Assistant",
  description:
    "Chat with Zuvi using real restaurant menus, Order Assurance checks, and explicit human approval for order placement and cancellation.",
};

export default function AssistantPage() {
  return (
    <AppShell showSectionIndex={false}>
      <AssistantView />
    </AppShell>
  );
}
