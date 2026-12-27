import React from "react";
import { AppShell } from "@/components/layout/AppShell";
import { AssistantIntroSection } from "@/components/dashboard/AssistantIntroSection";
import { DiscoveryPreview } from "@/components/dashboard/DiscoveryPreview";
import { WelcomeHero } from "@/components/dashboard/WelcomeHero";
import { AssuranceConceptSection } from "@/components/trust/AssuranceConceptSection";

export default function HomePage() {
  return (
    <AppShell showSectionIndex>
      <WelcomeHero />
      <DiscoveryPreview />
      <AssuranceConceptSection />
      <AssistantIntroSection />
    </AppShell>
  );
}
