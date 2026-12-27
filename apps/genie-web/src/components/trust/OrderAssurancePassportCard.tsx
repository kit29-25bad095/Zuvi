"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Fingerprint,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Badge, StatusIndicator } from "@/components/ui/Badge";
import { Surface } from "@/components/ui/Surface";
import type { OrderAssurancePassport, ValidatorName } from "@/lib/schemas/commerce";

const VALIDATOR_LABELS: Record<ValidatorName, string> = {
  diet: "Dietary Compatibility",
  allergen: "Allergen Safety",
  budget: "Budget Limit",
  eta: "Delivery Time (ETA)",
  preference: "Cuisine, Spice & Restrictions",
  catalogue: "Kitchen & Dish Availability",
};

const VALIDATOR_ORDER: readonly ValidatorName[] = [
  "diet",
  "allergen",
  "catalogue",
  "budget",
  "eta",
  "preference",
];

function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function OrderAssurancePassportCard({
  passport,
}: {
  passport: OrderAssurancePassport;
}) {
  const [copied, setCopied] = useState(false);

  async function copyHash() {
    try {
      await navigator.clipboard.writeText(passport.snapshotHash);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  }

  const headerTone =
    passport.overallStatus === "PASS"
      ? "border-pass-border bg-pass-bg/75"
      : passport.overallStatus === "UNCERTAIN"
        ? "border-uncertain-border bg-uncertain-bg/85"
        : "border-block-border bg-block-bg/80";

  return (
    <Surface
      tone="card"
      padded={false}
      className="overflow-hidden border-2 border-line-strong shadow-[var(--shadow-card)]"
      aria-label="Order Assurance Passport"
    >
      {/* Passport Header */}
      <div className={`passport-pattern border-b px-5 py-6 sm:px-6 ${headerTone}`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="mt-0.5 flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-current/20 bg-card shadow-xs">
              {passport.overallStatus === "PASS" ? (
                <ShieldCheck className="h-6 w-6 text-pass" aria-hidden="true" />
              ) : passport.overallStatus === "UNCERTAIN" ? (
                <AlertTriangle className="h-6 w-6 text-saffron-ink" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-6 w-6 text-block" aria-hidden="true" />
              )}
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-ink-secondary">
                Order Assurance Passport
              </p>
              <h2 className="mt-0.5 font-display text-2xl font-medium tracking-[-0.02em] text-ink sm:text-[1.7rem]">
                {passport.overallStatus === "PASS"
                  ? "All checks passed"
                  : passport.overallStatus === "UNCERTAIN"
                    ? "Held for review — uncertain metadata"
                    : "Blocked — resolve issues before ordering"}
              </h2>
              <p className="mt-1 font-mono text-xs text-ink-secondary">
                ID: {passport.passportId}
              </p>
            </div>
          </div>

          <StatusIndicator status={passport.overallStatus} />
        </div>

        {/* Metadata bar */}
        <dl className="mt-5 grid gap-3 border-t border-cocoa/12 pt-4 text-xs sm:grid-cols-3">
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Evaluated At
            </dt>
            <dd className="mt-1 inline-flex items-center gap-1.5 font-semibold text-ink">
              <Clock className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              {formatTimestamp(passport.evaluatedAt)}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Engine &amp; Ledger
            </dt>
            <dd className="mt-1 font-semibold text-ink">
              OAE {passport.engineVersion} · Ledger v{passport.constraintSummary.ledgerVersion}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
              Snapshot Hash
            </dt>
            <dd className="mt-1 flex items-center gap-1.5">
              <Fingerprint className="h-3.5 w-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
              <code className="truncate font-mono text-[11px] font-medium text-ink">
                {passport.snapshotHash.slice(0, 16)}…{passport.snapshotHash.slice(-6)}
              </code>
              <button
                type="button"
                onClick={() => void copyHash()}
                aria-label="Copy snapshot hash"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-line-strong bg-card text-ink-secondary transition-colors hover:border-coral/40 hover:text-coral-deep"
              >
                {copied ? (
                  <Check className="h-3.5 w-3.5 text-pass" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </dd>
          </div>
        </dl>
      </div>

      {/* Blocking & Uncertainty Summary */}
      {passport.blockingReasons.length > 0 ? (
        <div className="border-b border-block-border bg-block-bg/40 px-5 py-3.5 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-block">
            Blocking reasons (confirmation disabled)
          </p>
          <ul className="mt-1.5 space-y-1 text-sm text-ink">
            {passport.blockingReasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-block" aria-hidden="true" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {passport.uncertaintyReasons.length > 0 ? (
        <div className="border-b border-uncertain-border bg-uncertain-bg/50 px-5 py-3.5 sm:px-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-uncertain">
            Uncertainty reasons (confirmation disabled)
          </p>
          <ul className="mt-1.5 space-y-1 text-sm text-ink">
            {passport.uncertaintyReasons.map((reason, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-uncertain" aria-hidden="true" />
                <span>{reason}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Constraint Context Snapshot */}
      <div className="border-b border-line bg-surface/45 px-5 py-3.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-ink-secondary">Checked against:</span>
          <Badge variant="neutral">Diet: {passport.constraintSummary.diet}</Badge>
          <Badge variant="neutral">
            Allergens:{" "}
            {passport.constraintSummary.declaredAllergens.length > 0
              ? passport.constraintSummary.declaredAllergens.join(", ")
              : "None"}
          </Badge>
          {passport.constraintSummary.maxBudget !== null ? (
            <Badge variant="neutral">Budget ≤ ₹{passport.constraintSummary.maxBudget}</Badge>
          ) : null}
          {passport.constraintSummary.maxDeliveryMinutes !== null ? (
            <Badge variant="neutral">ETA ≤ {passport.constraintSummary.maxDeliveryMinutes} min</Badge>
          ) : null}
        </div>
      </div>

      {/* Individual Validator Checks */}
      <ul className="divide-y divide-line">
        {VALIDATOR_ORDER.map((name) => {
          const result = passport.validators[name];
          if (!result) return null;

          return (
            <li key={name} className="px-5 py-4 sm:px-6">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">
                      {VALIDATOR_LABELS[name]}
                    </p>
                    {result.isSafetyCritical ? (
                      <span className="rounded-full border border-saffron-border bg-saffron-soft px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-saffron-ink">
                        Safety critical
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-sm text-ink-secondary">{result.summary}</p>
                </div>
                <StatusIndicator status={result.status} />
              </div>

              {result.findings.length > 0 ? (
                <ul className="mt-2.5 space-y-1.5 rounded-[var(--radius-sm)] border border-line bg-ivory/75 p-3 text-xs text-ink">
                  {result.findings.map((finding, idx) => (
                    <li key={`${finding.code}-${idx}`} className="flex items-start gap-2">
                      {finding.severity === "BLOCK" ? (
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-block" aria-hidden="true" />
                      ) : finding.severity === "UNCERTAIN" ? (
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-saffron-ink" aria-hidden="true" />
                      ) : (
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-pass" aria-hidden="true" />
                      )}
                      <span>
                        {finding.dishName ? (
                          <strong className="font-semibold">{finding.dishName}: </strong>
                        ) : null}
                        {finding.message}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}

              {result.warnings.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs text-uncertain">
                  {result.warnings.map((warning, idx) => (
                    <li key={`${warning.code}-${idx}`} className="flex items-start gap-1.5">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{warning.message}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          );
        })}
      </ul>

      {/* Mandatory Disclaimer */}
      <div className="border-t border-line bg-ivory px-5 py-3.5 text-xs leading-relaxed text-ink-muted sm:px-6">
        <strong className="font-semibold text-ink-secondary">Important notice:</strong>{" "}
        This Order Assurance Passport is an automated assurance report generated by the deterministic backend Order Assurance Engine — it is{" "}
        <strong>not a medical certification or an authorization credential</strong>. Missing allergen metadata never establishes that a dish is allergen-free.
      </div>
    </Surface>
  );
}
