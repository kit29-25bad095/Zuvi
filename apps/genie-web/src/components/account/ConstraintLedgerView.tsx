"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField, InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { EmptyState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import {
  addRestrictionRequestSchema,
  RESTRICTION_TYPE_LABELS,
  RESTRICTION_TYPE_VALUES,
  updateLedgerSchema,
  type BffErrorPayload,
  type ConstraintLedger,
  type ConstraintPriority,
  type ExplicitRestriction,
  type RestrictionType,
} from "@/lib/schemas/account";

export function ConstraintLedgerView() {
  const { status } = useAuth();
  const [ledger, setLedger] = useState<ConstraintLedger | null>(null);
  const [ledgerVersion, setLedgerVersion] = useState<number>(1);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [banner, setBanner] = useState<{
    tone: "success" | "warning" | "error";
    title?: string;
    message: string;
  } | null>(null);

  // Extended ledger form fields
  const [maxDeliveryInput, setMaxDeliveryInput] = useState("");
  const [cuisineInput, setCuisineInput] = useState("");
  const [preferredCuisines, setPreferredCuisines] = useState<string[]>([]);
  const [cuisinePriority, setCuisinePriority] = useState<ConstraintPriority>("soft");
  const [spiceEnabled, setSpiceEnabled] = useState(false);
  const [spiceMin, setSpiceMin] = useState("");
  const [spiceMax, setSpiceMax] = useState("");
  const [spicePriority, setSpicePriority] = useState<ConstraintPriority>("soft");
  const [ledgerErrors, setLedgerErrors] = useState<Record<string, string>>({});
  const [savingLedger, setSavingLedger] = useState(false);

  // Add restriction form
  const [restrictionType, setRestrictionType] =
    useState<RestrictionType>("exclude_ingredient");
  const [restrictionValue, setRestrictionValue] = useState("");
  const [restrictionPriority, setRestrictionPriority] =
    useState<ConstraintPriority>("hard");
  const [restrictionError, setRestrictionError] = useState<string | null>(null);
  const [addingRestriction, setAddingRestriction] = useState(false);

  // Hard restriction confirmation modal
  const [pendingHardRemove, setPendingHardRemove] =
    useState<ExplicitRestriction | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [resolvingConflicts, setResolvingConflicts] = useState(false);

  const syncFormFromLedger = useCallback((next: ConstraintLedger, version: number) => {
    setLedger(next);
    setLedgerVersion(version);
    setMaxDeliveryInput(
      next.maxDeliveryMinutes !== null ? String(next.maxDeliveryMinutes) : ""
    );
    setPreferredCuisines(next.preferredCuisines);
    setCuisinePriority(next.cuisinePriority);
    if (next.spicePreference) {
      setSpiceEnabled(true);
      setSpiceMin(next.spicePreference.min !== undefined ? String(next.spicePreference.min) : "");
      setSpiceMax(next.spicePreference.max !== undefined ? String(next.spicePreference.max) : "");
      setSpicePriority(next.spicePreference.priority);
    } else {
      setSpiceEnabled(false);
      setSpiceMin("");
      setSpiceMax("");
      setSpicePriority("soft");
    }
  }, []);

  const fetchLedger = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (opts?.silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const response = await fetch("/api/constraints", { cache: "no-store" });
        const data = (await response.json().catch(() => null)) as
          | { success: true; ledgerVersion: number; ledger: ConstraintLedger }
          | BffErrorPayload
          | null;

        if (!response.ok || !data || !data.success) {
          setBanner({
            tone: "error",
            message:
              (data && !data.success ? data.message : null) ||
              "Unable to load your constraint ledger.",
          });
          return;
        }
        syncFormFromLedger(data.ledger, data.ledgerVersion);
      } catch {
        setBanner({
          tone: "error",
          message: "Could not reach the server to load your constraint ledger.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [syncFormFromLedger]
  );

  useEffect(() => {
    if (status === "authenticated") {
      void fetchLedger();
    } else if (status === "unauthenticated") {
      setLoading(false);
    }
  }, [status, fetchLedger]);

  function addCuisine() {
    const cleaned = cuisineInput.trim().toLowerCase();
    if (!cleaned) return;
    if (preferredCuisines.length >= 10) {
      setLedgerErrors((prev) => ({
        ...prev,
        preferredCuisines: "You can list up to 10 preferred cuisines.",
      }));
      return;
    }
    if (!preferredCuisines.includes(cleaned)) {
      setPreferredCuisines((prev) => [...prev, cleaned]);
    }
    setCuisineInput("");
    setLedgerErrors((prev) => {
      const next = { ...prev };
      delete next.preferredCuisines;
      return next;
    });
  }

  async function handleSaveLedger(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBanner(null);
    setLedgerErrors({});

    const deliveryTrimmed = maxDeliveryInput.trim();
    const maxDeliveryMinutes =
      deliveryTrimmed.length === 0 ? null : Number(deliveryTrimmed);

    let spicePreference: { min?: number; max?: number; priority: ConstraintPriority } | null =
      null;
    if (spiceEnabled) {
      const parsedMin = spiceMin.trim() === "" ? undefined : Number(spiceMin);
      const parsedMax = spiceMax.trim() === "" ? undefined : Number(spiceMax);
      spicePreference = {
        ...(parsedMin !== undefined ? { min: parsedMin } : {}),
        ...(parsedMax !== undefined ? { max: parsedMax } : {}),
        priority: spicePriority,
      };
    }

    const payload = {
      expectedVersion: ledgerVersion,
      maxDeliveryMinutes: Number.isNaN(maxDeliveryMinutes) ? -1 : maxDeliveryMinutes,
      preferredCuisines,
      cuisinePriority,
      spicePreference,
    };

    const parsed = updateLedgerSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "body");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setLedgerErrors(nextErrors);
      return;
    }

    setSavingLedger(true);
    try {
      const response = await fetch("/api/constraints", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await response.json().catch(() => null)) as
        | {
            success: true;
            ledgerVersion: number;
            ledger: ConstraintLedger;
          }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        if (response.status === 409 && err?.error === "LEDGER_VERSION_CONFLICT") {
          setBanner({
            tone: "warning",
            title: "Ledger updated elsewhere",
            message:
              "Your constraint ledger changed in another tab or session. The latest version has been reloaded — review and try saving again.",
          });
          await fetchLedger({ silent: true });
          return;
        }
        setBanner({
          tone: "error",
          message: err?.message || "Unable to update your constraint ledger.",
        });
        return;
      }

      syncFormFromLedger(data.ledger, data.ledgerVersion);
      setBanner({
        tone: "success",
        message: `Constraint ledger updated (v${data.ledgerVersion}). Any pending order previews will be revalidated.`,
      });
    } catch {
      setBanner({ tone: "error", message: "Could not reach the server." });
    } finally {
      setSavingLedger(false);
    }
  }

  async function handleAddRestriction(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setRestrictionError(null);
    setBanner(null);

    const parsed = addRestrictionRequestSchema.safeParse({
      type: restrictionType,
      value: restrictionValue,
      priority: restrictionPriority,
      expectedVersion: ledgerVersion,
    });

    if (!parsed.success) {
      setRestrictionError(parsed.error.issues[0]?.message ?? "Invalid restriction.");
      return;
    }

    setAddingRestriction(true);
    try {
      const response = await fetch("/api/constraints/restrictions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true; ledgerVersion: number; ledger: ConstraintLedger }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        if (response.status === 409 && err?.error === "LEDGER_VERSION_CONFLICT") {
          setBanner({
            tone: "warning",
            title: "Version conflict",
            message: "Your ledger changed concurrently. Reloaded the latest version.",
          });
          await fetchLedger({ silent: true });
          return;
        }
        setRestrictionError(err?.message || "Unable to add restriction.");
        return;
      }

      syncFormFromLedger(data.ledger, data.ledgerVersion);
      setRestrictionValue("");
      setBanner({
        tone: "success",
        message: `Added ${restrictionPriority} restriction (ledger v${data.ledgerVersion}).`,
      });
    } catch {
      setRestrictionError("Could not reach the server.");
    } finally {
      setAddingRestriction(false);
    }
  }

  async function executeRemoveRestriction(
    restriction: ExplicitRestriction,
    explicitSafetyOverride: boolean
  ) {
    setRemovingId(restriction.id);
    setBanner(null);

    const params = new URLSearchParams({
      expectedVersion: String(ledgerVersion),
      explicitSafetyOverride: explicitSafetyOverride ? "true" : "false",
    });

    try {
      const response = await fetch(
        `/api/constraints/restrictions/${encodeURIComponent(restriction.id)}?${params.toString()}`,
        { method: "DELETE" }
      );
      const data = (await response.json().catch(() => null)) as
        | { success: true; ledgerVersion: number; ledger: ConstraintLedger }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        setPendingHardRemove(null);
        if (
          response.status === 409 &&
          (err?.error === "HARD_CONSTRAINT_PROTECTED" ||
            err?.error === "LEDGER_VERSION_CONFLICT")
        ) {
          setBanner({
            tone: "warning",
            title:
              err.error === "HARD_CONSTRAINT_PROTECTED"
                ? "Hard restriction protected"
                : "Version conflict",
            message:
              err.error === "HARD_CONSTRAINT_PROTECTED"
                ? "The backend blocked removing this hard restriction without explicit safety override and logged a conflict. Your ledger has been refreshed to the latest version."
                : "Your ledger changed concurrently and has been refreshed to the latest version.",
          });
          await fetchLedger({ silent: true });
          return;
        }
        setBanner({
          tone: "error",
          message: err?.message || "Could not remove this restriction.",
        });
        return;
      }

      setPendingHardRemove(null);
      syncFormFromLedger(data.ledger, data.ledgerVersion);
      setBanner({
        tone: "success",
        message: `Removed restriction "${restriction.value}" (ledger v${data.ledgerVersion}).`,
      });
    } catch {
      setPendingHardRemove(null);
      setBanner({ tone: "error", message: "Could not reach the server." });
    } finally {
      setRemovingId(null);
    }
  }

  async function handleResolveConflicts() {
    setResolvingConflicts(true);
    setBanner(null);
    try {
      const response = await fetch("/api/constraints/conflicts/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedVersion: ledgerVersion }),
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true; ledgerVersion: number; ledger: ConstraintLedger }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        if (response.status === 409 && err?.error === "LEDGER_VERSION_CONFLICT") {
          setBanner({
            tone: "warning",
            title: "Version conflict",
            message: "Ledger changed concurrently. Latest version reloaded.",
          });
          await fetchLedger({ silent: true });
          return;
        }
        setBanner({
          tone: "error",
          message: err?.message || "Unable to resolve conflicts.",
        });
        return;
      }

      syncFormFromLedger(data.ledger, data.ledgerVersion);
      setBanner({
        tone: "success",
        message: `Conflict notices acknowledged and cleared (ledger v${data.ledgerVersion}). Your saved hard constraints remain active.`,
      });
    } catch {
      setBanner({ tone: "error", message: "Could not reach the server." });
    } finally {
      setResolvingConflicts(false);
    }
  }

  if (status === "loading" || (status === "authenticated" && loading)) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <LoadingSkeleton className="h-10 w-72" />
        <LoadingSkeleton className="h-40 w-full" />
        <LoadingSkeleton className="h-64 w-full" />
      </div>
    );
  }

  if (status !== "authenticated" || !ledger) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<SlidersHorizontal className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to manage your Constraint Ledger"
          description="Your persistent dietary restrictions, delivery-time limits, cuisine preferences, spice bounds, and conflict log are stored securely with your account."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/login?next=/preferences" variant="primary" size="md">
                Sign in
              </ButtonLink>
              <ButtonLink href="/signup?next=/preferences" variant="secondary" size="md">
                Create account
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <>
      <div className="mx-auto max-w-4xl space-y-8">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
              Order Assurance Authority
            </p>
            <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
              Persistent Constraint Ledger
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-secondary">
              Every update increments your ledger version using optimistic locking. Zuvi’s Order Assurance Engine evaluates these constraints deterministically before confirming any order.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Badge variant="saffron">Ledger v{ledgerVersion}</Badge>
            <Button
              variant="secondary"
              size="sm"
              disabled={refreshing}
              onClick={() => void fetchLedger({ silent: true })}
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
          </div>
        </div>

        {banner ? (
          <InlineBanner
            tone={banner.tone}
            title={banner.title}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        ) : null}

        {/* Read-only summary of profile safety fields */}
        <Surface tone="sand" className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-forest">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                Active Profile Safety Snapshot
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
                Diet, declared allergens, and default budget are stored separately in your profile and combined with this ledger by the backend.
              </p>
            </div>
            <Link
              href="/account"
              className="text-xs font-medium text-forest underline underline-offset-4 hover:text-forest-hover"
            >
              Edit in Account →
            </Link>
          </div>

          <dl className="mt-4 grid gap-4 sm:grid-cols-3">
            <div className="rounded-[var(--radius-sm)] border border-line bg-card p-3.5">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Diet
              </dt>
              <dd className="mt-1 font-medium capitalize text-ink">
                {ledger.diet}
                {ledger.jainRequired && ledger.diet !== "jain" ? " (Jain required)" : ""}
              </dd>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-line bg-card p-3.5">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Declared Allergens
              </dt>
              <dd className="mt-1 text-sm font-medium text-ink">
                {ledger.declaredAllergens.length > 0
                  ? ledger.declaredAllergens.join(", ")
                  : "None declared"}
              </dd>
            </div>
            <div className="rounded-[var(--radius-sm)] border border-line bg-card p-3.5">
              <dt className="text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                Default Budget
              </dt>
              <dd className="mt-1 font-medium text-ink">
                {ledger.maxBudget !== null ? `₹${ledger.maxBudget}` : "Not set"}
              </dd>
            </div>
          </dl>
        </Surface>

        {/* Conflicts section */}
        <Surface
          tone="card"
          className={`p-6 ${
            ledger.conflicts.length > 0 ? "border-uncertain-border bg-uncertain-bg/35" : ""
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-medium text-ink">
                Active conflicts ({ledger.conflicts.length})
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                When an update tries to relax a protected safety rule without explicit override, the backend keeps your existing constraint and logs a conflict here.
              </p>
            </div>

            {ledger.conflicts.length > 0 ? (
              <Button
                size="sm"
                variant="secondary"
                disabled={resolvingConflicts}
                onClick={() => void handleResolveConflicts()}
              >
                {resolvingConflicts ? "Resolving…" : "Acknowledge & resolve"}
              </Button>
            ) : null}
          </div>

          {ledger.conflicts.length === 0 ? (
            <p className="mt-4 inline-flex items-center gap-2 text-sm text-pass">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              No unresolved constraint conflicts.
            </p>
          ) : (
            <>
              <ul className="mt-4 space-y-2.5">
                {ledger.conflicts.map((conflict, idx) => (
                  <li
                    key={`${conflict.field}-${idx}`}
                    className="rounded-[var(--radius-sm)] border border-uncertain-border bg-card p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-uncertain" aria-hidden="true" />
                      <span className="font-semibold text-ink">{conflict.field}</span>
                      <Badge variant="uncertain">{conflict.resolution}</Badge>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                      {conflict.reason}
                    </p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-muted">
                Resolving clears these conflict notices only — it does not relax or remove any active hard constraint.
              </p>
            </>
          )}
        </Surface>

        {/* Delivery, Cuisine & Spice Preferences Form */}
        <Surface tone="card" className="p-6 sm:p-7">
          <h2 className="font-display text-2xl font-medium text-ink">
            Delivery, cuisine &amp; spice rules
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Saved via <code className="rounded bg-surface px-1.5 py-0.5 text-xs">PATCH /api/constraints</code> with optimistic lock <code className="rounded bg-surface px-1.5 py-0.5 text-xs">expectedVersion={ledgerVersion}</code>.
          </p>

          <form onSubmit={handleSaveLedger} noValidate className="mt-6 space-y-6">
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                id="ledger-delivery"
                label="Max delivery time (minutes)"
                error={ledgerErrors.maxDeliveryMinutes}
                hint="1–240 minutes. Leave blank for no time limit."
              >
                <input
                  id="ledger-delivery"
                  type="number"
                  min={1}
                  max={240}
                  step={1}
                  value={maxDeliveryInput}
                  onChange={(e) => setMaxDeliveryInput(e.target.value)}
                  placeholder="45"
                  className={INPUT_CLASSES}
                />
              </FormField>

              <FormField
                id="ledger-cuisine-priority"
                label="Cuisine priority"
                hint="Hard blocks non-matching cuisines; soft ranks them as preference."
              >
                <select
                  id="ledger-cuisine-priority"
                  value={cuisinePriority}
                  onChange={(e) => setCuisinePriority(e.target.value as ConstraintPriority)}
                  className={INPUT_CLASSES}
                >
                  <option value="soft">Soft preference</option>
                  <option value="hard">Hard requirement</option>
                </select>
              </FormField>
            </div>

            <FormField
              id="ledger-cuisines"
              label="Preferred cuisines"
              error={ledgerErrors.preferredCuisines}
              hint="Up to 10 cuisines (e.g., south indian, north indian, coastal)."
            >
              <div className="flex gap-2">
                <input
                  id="ledger-cuisines"
                  type="text"
                  value={cuisineInput}
                  onChange={(e) => setCuisineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addCuisine();
                    }
                  }}
                  placeholder="Add cuisine"
                  className={INPUT_CLASSES}
                />
                <Button type="button" variant="secondary" size="md" onClick={addCuisine}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
              {preferredCuisines.length > 0 ? (
                <ul className="mt-2.5 flex flex-wrap gap-2">
                  {preferredCuisines.map((c) => (
                    <li
                      key={c}
                      className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-line-strong bg-surface px-2.5 py-1 text-xs font-medium capitalize text-ink"
                    >
                      <span>{c}</span>
                      <button
                        type="button"
                        aria-label={`Remove cuisine ${c}`}
                        onClick={() =>
                          setPreferredCuisines((prev) => prev.filter((item) => item !== c))
                        }
                        className="text-ink-muted hover:text-ink"
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-ink-muted">No cuisine preferences saved.</p>
              )}
            </FormField>

            <div className="rounded-[var(--radius-md)] border border-line bg-surface/50 p-4 space-y-4">
              <label className="flex cursor-pointer items-center gap-2.5 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  checked={spiceEnabled}
                  onChange={(e) => setSpiceEnabled(e.target.checked)}
                  className="h-4 w-4 accent-coral-deep"
                />
                Set spice level range (0–5)
              </label>

              {spiceEnabled ? (
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField id="spice-min" label="Min spice (0–5)">
                    <input
                      id="spice-min"
                      type="number"
                      min={0}
                      max={5}
                      step={1}
                      value={spiceMin}
                      onChange={(e) => setSpiceMin(e.target.value)}
                      placeholder="0"
                      className={INPUT_CLASSES}
                    />
                  </FormField>
                  <FormField id="spice-max" label="Max spice (0–5)">
                    <input
                      id="spice-max"
                      type="number"
                      min={0}
                      max={5}
                      step={1}
                      value={spiceMax}
                      onChange={(e) => setSpiceMax(e.target.value)}
                      placeholder="3"
                      className={INPUT_CLASSES}
                    />
                  </FormField>
                  <FormField id="spice-priority" label="Priority">
                    <select
                      id="spice-priority"
                      value={spicePriority}
                      onChange={(e) => setSpicePriority(e.target.value as ConstraintPriority)}
                      className={INPUT_CLASSES}
                    >
                      <option value="soft">Soft preference</option>
                      <option value="hard">Hard requirement</option>
                    </select>
                  </FormField>
                </div>
              ) : null}

              {ledgerErrors.spicePreference ? (
                <p role="alert" className="text-xs font-medium text-block">
                  {ledgerErrors.spicePreference}
                </p>
              ) : null}
            </div>

            <div className="flex justify-end">
              <Button type="submit" disabled={savingLedger}>
                {savingLedger ? "Saving ledger…" : `Save rules (v${ledgerVersion})`}
              </Button>
            </div>
          </form>
        </Surface>

        {/* Explicit Restrictions */}
        <Surface tone="card" className="p-6 sm:p-7">
          <h2 className="font-display text-2xl font-medium text-ink">
            Explicit restrictions
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Exclude specific ingredients, dish keywords, or cuisines. Hard restrictions are protected by the backend and cannot be silently removed.
          </p>

          <form
            onSubmit={handleAddRestriction}
            noValidate
            className="mt-5 grid gap-3 rounded-[var(--radius-md)] border border-line bg-surface/55 p-4 sm:grid-cols-[1.1fr_1.2fr_0.75fr_auto] sm:items-end"
          >
            <FormField id="rst-type" label="Type">
              <select
                id="rst-type"
                value={restrictionType}
                onChange={(e) => setRestrictionType(e.target.value as RestrictionType)}
                className={INPUT_CLASSES}
              >
                {RESTRICTION_TYPE_VALUES.map((type) => (
                  <option key={type} value={type}>
                    {RESTRICTION_TYPE_LABELS[type]}
                  </option>
                ))}
              </select>
            </FormField>

            <FormField id="rst-value" label="Value" error={restrictionError ?? undefined}>
              <input
                id="rst-value"
                type="text"
                value={restrictionValue}
                onChange={(e) => setRestrictionValue(e.target.value)}
                placeholder="e.g., mushroom, onion, fried"
                className={INPUT_CLASSES}
              />
            </FormField>

            <FormField id="rst-priority" label="Priority">
              <select
                id="rst-priority"
                value={restrictionPriority}
                onChange={(e) => setRestrictionPriority(e.target.value as ConstraintPriority)}
                className={INPUT_CLASSES}
              >
                <option value="hard">Hard</option>
                <option value="soft">Soft</option>
              </select>
            </FormField>

            <Button type="submit" size="md" disabled={addingRestriction}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {addingRestriction ? "Adding…" : "Add"}
            </Button>
          </form>

          <div className="mt-6">
            {ledger.explicitRestrictions.length === 0 ? (
              <p className="text-sm text-ink-muted">No explicit restrictions added yet.</p>
            ) : (
              <ul className="divide-y divide-line rounded-[var(--radius-md)] border border-line bg-ivory/65">
                {ledger.explicitRestrictions.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-ink">{r.value}</span>
                        {r.priority === "hard" ? (
                          <Badge variant="block">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            Hard
                          </Badge>
                        ) : (
                          <Badge variant="neutral">Soft</Badge>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-ink-muted">
                        {RESTRICTION_TYPE_LABELS[r.type] ?? r.type} · ID {r.id}
                      </p>
                    </div>

                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={removingId === r.id}
                      onClick={() => {
                        if (r.priority === "hard") {
                          setPendingHardRemove(r);
                        } else {
                          void executeRemoveRestriction(r, false);
                        }
                      }}
                      className="text-block hover:bg-block-bg"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Surface>
      </div>

      <ConfirmDialog
        open={pendingHardRemove !== null}
        title="Override protected hard restriction?"
        description={
          pendingHardRemove
            ? `"${pendingHardRemove.value}" (${pendingHardRemove.id}) is a hard restriction enforced by the Order Assurance Engine. Removing it requires an explicit safety override.`
            : ""
        }
        confirmLabel="Override & remove"
        tone="danger"
        busy={removingId !== null}
        requireCheckboxLabel="I confirm I want to override this hard safety restriction (explicitSafetyOverride=true)."
        onCancel={() => setPendingHardRemove(null)}
        onConfirm={() => {
          if (!pendingHardRemove) return;
          void executeRemoveRestriction(pendingHardRemove, true);
        }}
      />
    </>
  );
}
