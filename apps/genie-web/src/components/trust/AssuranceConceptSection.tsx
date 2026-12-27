import React from "react";
import { AlertTriangle, ShieldCheck } from "lucide-react";
import { PreviewTag, StatusIndicator } from "@/components/ui/Badge";
import { Surface } from "@/components/ui/Surface";
import type { AssuranceCheckItem } from "@/lib/types";

const ILLUSTRATIVE_CHECKS: readonly AssuranceCheckItem[] = [
  {
    id: "diet",
    label: "Dietary preference",
    status: "PASS",
    summary: "Checked against saved diet setting",
    detail: "Example: vegetarian or Jain-friendly flags verified deterministically against dish metadata.",
  },
  {
    id: "allergen",
    label: "Allergen metadata",
    status: "UNCERTAIN",
    summary: "Missing metadata needs attention",
    detail: "When a dish has an empty allergen list, Zuvi flags it as uncertain rather than assuming it is safe.",
  },
  {
    id: "budget",
    label: "Budget ceiling",
    status: "PASS",
    summary: "Authoritative server pricing",
    detail: "Subtotals, delivery fees, and total payable amount are checked against your saved budget.",
  },
  {
    id: "catalogue",
    label: "Restaurant & availability",
    status: "BLOCK",
    summary: "Closed kitchens cannot accept orders",
    detail: "If a restaurant closes or a dish disappears before confirmation, placement is blocked.",
  },
];

export function AssuranceConceptSection() {
  return (
    <section id="trust" aria-labelledby="trust-heading" className="scroll-mt-24 pt-20">
      <div className="grid gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-terracotta">
            Proof Before Place
          </p>
          <h2
            id="trust-heading"
            className="mt-1.5 font-display text-2xl font-medium tracking-[-0.02em] text-ink sm:text-[2.1rem]"
          >
            Every check explained before you confirm
          </h2>
          <p className="mt-4 text-sm leading-[1.7] text-ink-secondary sm:text-[15px]">
            Before placing an order, Zuvi’s Order Assurance Engine evaluates your
            cart against your saved constraints and generates an Order Assurance
            Passport. The AI helps you explore — deterministic backend checks make
            the final call.
          </p>

          <div className="mt-6 rounded-[var(--radius-md)] border border-uncertain-border bg-uncertain-bg px-4 py-3.5">
            <div className="flex items-start gap-2.5">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-uncertain"
                aria-hidden="true"
              />
              <p className="text-[13px] leading-relaxed text-ink">
                <strong className="font-semibold text-uncertain">
                  Safety rule:
                </strong>{" "}
                Missing allergen metadata is never shown as proof that a dish is
                allergen-free. Ambiguous dishes are held as uncertain for your
                review.
              </p>
            </div>
          </div>

          <p id="principles" className="mt-5 text-xs leading-relaxed text-ink-muted">
            Orders above ₹2,000 require an extra explicit confirmation step before
            they can be submitted.
          </p>
        </div>

        {/* Illustrative Order Assurance Concept Card (NOT a live validated passport) */}
        <Surface tone="card" padded={false} className="overflow-hidden border-line-strong">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface/80 px-5 py-3.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-forest">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              Order Assurance Concept
            </div>
            <PreviewTag>Illustrative demonstration only</PreviewTag>
          </div>

          <ul className="divide-y divide-line">
            {ILLUSTRATIVE_CHECKS.map((check) => (
              <li
                key={check.id}
                className="flex flex-col gap-2 px-5 py-4 transition-colors hover:bg-ivory/60 sm:flex-row sm:items-start sm:justify-between sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink">{check.label}</p>
                  <p className="mt-0.5 text-[13px] font-medium text-ink-secondary">
                    {check.summary}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    {check.detail}
                  </p>
                </div>
                <div className="shrink-0 sm:pt-0.5">
                  <StatusIndicator status={check.status} />
                </div>
              </li>
            ))}
          </ul>

          <div className="border-t border-line bg-ivory px-5 py-3 text-xs text-ink-muted">
            This layout illustrates how Zuvi presents verification states — it is
            not a live validated Order Assurance Passport.
          </div>
        </Surface>
      </div>
    </section>
  );
}
