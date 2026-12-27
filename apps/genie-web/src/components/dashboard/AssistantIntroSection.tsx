import React from "react";
import { ArrowRight, Lock, MessageSquareText, Sparkles } from "lucide-react";
import { ButtonLink } from "@/components/ui/Button";
import { Surface } from "@/components/ui/Surface";

export function AssistantIntroSection() {
  return (
    <section id="assistant" aria-labelledby="assistant-heading" className="scroll-mt-24 pt-24">
      <Surface
        tone="cocoa"
        className="overflow-hidden rounded-[var(--radius-lg)] p-7 sm:p-11"
      >
        <div className="grid gap-9 lg:grid-cols-[1.08fr_0.92fr] lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-saffron">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Ask Zuvi AI
              </p>
              <span className="inline-flex items-center rounded-full border border-saffron/60 bg-saffron/20 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-saffron">
                Gemini + MCP
              </span>
            </div>
            <h2
              id="assistant-heading"
              className="mt-2.5 font-display text-3xl font-medium tracking-[-0.025em] text-card sm:text-[2.25rem]"
            >
              Ask in plain language.{" "}
              <span className="italic text-saffron">Keep every rule intact.</span>
            </h2>
            <p className="mt-4 text-sm leading-[1.7] text-surface/85 sm:text-[15px]">
              Tell Zuvi what you feel like eating while it searches live restaurants,
              checks menus, updates your cart, and runs your Order Assurance Passport —
              never silently dropping an allergy or dietary rule.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <ButtonLink href="/assistant" variant="primary" size="md">
                Open Ask Zuvi
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </ButtonLink>
              <p className="inline-flex items-center gap-2 text-xs font-medium text-surface/85">
                <Lock className="h-3.5 w-3.5 shrink-0 text-saffron" aria-hidden="true" />
                Placement &amp; cancellation always wait for you.
              </p>
            </div>
          </div>

          <div className="rounded-[var(--radius-md)] border border-card/15 bg-card p-6 text-cocoa shadow-[var(--shadow-card)]">
            <div className="mb-3.5 flex items-center justify-between text-xs text-ink-muted">
              <span className="inline-flex items-center gap-1.5 font-semibold text-cocoa">
                <MessageSquareText className="h-3.5 w-3.5 text-coral" aria-hidden="true" />
                Example prompt
              </span>
              <span className="rounded-full bg-coral-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-coral-deep">
                6 safe tools
              </span>
            </div>

            <blockquote className="rounded-[var(--radius-sm)] border border-line bg-ivory px-4 py-4 font-display text-[18px] italic leading-snug text-cocoa">
              “I’m looking for something vegetarian, filling, and under ₹300.”
            </blockquote>

            <div className="mt-4 flex flex-wrap gap-2 text-[11px] font-semibold text-ink-secondary">
              <span className="rounded-full border border-line bg-surface px-3 py-1">
                Diet preserved
              </span>
              <span className="rounded-full border border-line bg-surface px-3 py-1">
                Budget checked
              </span>
              <span className="rounded-full border border-uncertain-border bg-uncertain-bg px-3 py-1 text-uncertain">
                Allergens flagged
              </span>
            </div>
          </div>
        </div>
      </Surface>
    </section>
  );
}
