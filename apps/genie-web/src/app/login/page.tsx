import React, { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { FoodImage } from "@/components/ui/FoodImage";
import { LoadingSkeleton } from "@/components/ui/States";

export const metadata = {
  title: "Sign in — Zuvi",
};

export default function LoginPage() {
  return (
    <AppShell showSectionIndex={false}>
      <div className="mx-auto grid max-w-4xl items-center gap-12 lg:grid-cols-[0.95fr_1.05fr]">
        <div className="hidden lg:block">
          <div className="relative">
            <div
              aria-hidden="true"
              className="absolute -inset-2.5 -z-10 -rotate-2 rounded-[24px] border border-coral/20 bg-surface"
            />
            <FoodImage
              src="/images/hero-bowl.jpg"
              alt="Handmade ceramic bowl of saffron vegetable pulao on cream linen"
              aspectClass="aspect-[4/4.6]"
              className="rounded-[var(--radius-lg)] border border-line-strong shadow-[var(--shadow-card)]"
            />
          </div>
          <p className="mt-5 font-display text-2xl italic font-medium text-cocoa">
            Think. <span className="text-coral">Check.</span> Order.
          </p>
          <p className="mt-1.5 flex items-start gap-2 text-sm leading-relaxed text-ink-secondary">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden="true" />
            <span>Your saved dietary rules travel with every check before an order is ever placed.</span>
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
          <LoginForm />
        </Suspense>
      </div>
    </AppShell>
  );
}
