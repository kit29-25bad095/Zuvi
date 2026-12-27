import React, { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { FoodImage } from "@/components/ui/FoodImage";
import { LoadingSkeleton } from "@/components/ui/States";

export const metadata = {
  title: "Create account — Zuvi",
};

export default function SignupPage() {
  return (
    <AppShell showSectionIndex={false}>
      <div className="mx-auto grid max-w-5xl items-start gap-12 lg:grid-cols-[0.82fr_1.18fr]">
        <div className="hidden lg:block lg:sticky lg:top-28">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-2.5 -z-10 rotate-2 rounded-[24px] border border-saffron/45 bg-saffron-soft/60"
            />
            <FoodImage
              src="/images/editorial-south-indian.jpg"
              alt="Crisp golden masala dosa with coconut chutney and sambar on speckled stoneware"
              aspectClass="aspect-[4/4.2]"
              className="rounded-[var(--radius-lg)] border border-line-strong shadow-[var(--shadow-card)]"
            />
          </div>
          <h2 className="mt-5 font-display text-2xl font-medium tracking-[-0.02em] text-cocoa">
            Built around <span className="italic text-coral">your</span> rules
          </h2>
          <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-ink-secondary">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden="true" />
            <span>
              Every account stores dietary preferences, declared allergens, and a versioned constraint ledger checked before confirmation.
            </span>
          </p>
        </div>

        <Suspense
          fallback={
            <div className="rounded-[var(--radius-lg)] border border-line bg-card p-8 space-y-4">
              <LoadingSkeleton className="h-6 w-1/3" />
              <LoadingSkeleton className="h-11 w-full" />
              <LoadingSkeleton className="h-11 w-full" />
            </div>
          }
        >
          <SignupForm />
        </Suspense>
      </div>
    </AppShell>
  );
}
