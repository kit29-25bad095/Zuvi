"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, CheckCircle2, Eye, EyeOff, Plus, ShieldCheck, X } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Button } from "@/components/ui/Button";
import { FormField, InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { Surface } from "@/components/ui/Surface";
import {
  allergenEntrySchema,
  DIET_OPTIONS,
  sanitizeRedirectPath,
  signupSchema,
  type BffErrorPayload,
  type DietType,
  type ZuviProfile,
  type ZuviUser,
} from "@/lib/schemas/account";

function getPasswordFeedback(pw: string): { label: string; score: number; tone: string } {
  if (!pw) return { label: "", score: 0, tone: "bg-surface-deep" };
  let score = 0;
  if (pw.length >= 8) score += 1;
  if (pw.length >= 12) score += 1;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) score += 1;
  if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) score += 1;

  if (pw.length < 8) return { label: "Minimum 8 characters required", score: 1, tone: "bg-block" };
  if (score <= 2) return { label: "Fair password", score: 2, tone: "bg-saffron" };
  if (score === 3) return { label: "Good password", score: 3, tone: "bg-coral" };
  return { label: "Strong password", score: 4, tone: "bg-pass" };
}

export function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/account");
  const { applyAuthenticatedUser } = useAuth();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [diet, setDiet] = useState<DietType>("veg");
  const [allergenInput, setAllergenInput] = useState("");
  const [allergens, setAllergens] = useState<string[]>([]);
  const [budgetInput, setBudgetInput] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const pwFeedback = getPasswordFeedback(password);

  function addAllergen() {
    const parsed = allergenEntrySchema.safeParse(allergenInput);
    if (!parsed.success) {
      setFieldErrors((prev) => ({
        ...prev,
        allergens: parsed.error.issues[0]?.message ?? "Invalid allergen entry.",
      }));
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.allergens;
      return next;
    });
    if (!allergens.includes(parsed.data)) {
      if (allergens.length >= 25) {
        setFieldErrors((prev) => ({ ...prev, allergens: "Up to 25 allergens allowed." }));
        return;
      }
      setAllergens((prev) => [...prev, parsed.data]);
    }
    setAllergenInput("");
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const budgetTrimmed = budgetInput.trim();
    const defaultBudget =
      budgetTrimmed.length === 0 ? null : Number(budgetTrimmed);

    const payload = {
      email,
      password,
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
      diet,
      allergens,
      defaultBudget: Number.isNaN(defaultBudget) ? -1 : defaultBudget,
    };

    const parsed = signupSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "body");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = (await response.json().catch(() => null)) as
        | { success: true; user: ZuviUser; profile: ZuviProfile | null }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        if (err?.details) {
          const nextErrors: Record<string, string> = {};
          for (const d of err.details) nextErrors[d.field] = d.message;
          setFieldErrors(nextErrors);
        }
        setFormError(err?.message || "Could not create your account.");
        return;
      }

      applyAuthenticatedUser(data.user, data.profile);
      router.push(nextPath);
      router.refresh();
    } catch {
      setFormError("Unable to reach the server. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Surface tone="card" className="rounded-[var(--radius-lg)] border-line-strong p-7 shadow-[var(--shadow-card)] sm:p-10">
      <div className="mb-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-coral-deep">
          Get started
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-medium tracking-[-0.025em] text-cocoa">
          Create your Zuvi account
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Set your baseline dietary rules now. You can refine restrictions and delivery limits any time.
        </p>
      </div>

      {formError ? (
        <div className="mb-5">
          <InlineBanner tone="error" message={formError} />
        </div>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="signup-name" label="Full name" error={fieldErrors.fullName}>
            <input
              id="signup-name"
              type="text"
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Aarav Mehta"
              className={INPUT_CLASSES}
            />
          </FormField>

          <FormField
            id="signup-budget"
            label="Default budget (₹)"
            error={fieldErrors.defaultBudget}
            hint="Optional per-order ceiling"
          >
            <input
              id="signup-budget"
              type="number"
              min={1}
              step={1}
              value={budgetInput}
              onChange={(e) => setBudgetInput(e.target.value)}
              placeholder="500"
              className={INPUT_CLASSES}
            />
          </FormField>
        </div>

        <FormField id="signup-email" label="Email address" error={fieldErrors.email} required>
          <input
            id="signup-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            placeholder="you@example.com"
            className={INPUT_CLASSES}
          />
        </FormField>

        <FormField
          id="signup-password"
          label="Password"
          error={fieldErrors.password}
          required
        >
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              placeholder="At least 8 characters"
              className={`${INPUT_CLASSES} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted transition-colors hover:bg-surface hover:text-cocoa cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          {password.length > 0 ? (
            <div className="mt-2 space-y-1.5" aria-live="polite">
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((step) => (
                  <span
                    key={step}
                    className={`h-1.5 flex-1 rounded-full transition-colors ${
                      step <= pwFeedback.score ? pwFeedback.tone : "bg-surface-deep"
                    }`}
                  />
                ))}
              </div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                {password.length >= 8 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-pass" aria-hidden="true" />
                ) : null}
                {pwFeedback.label}
              </p>
            </div>
          ) : (
            <p className="text-xs text-ink-muted">Use at least 8 characters.</p>
          )}
        </FormField>

        <FormField id="signup-diet" label="Dietary preference" error={fieldErrors.diet}>
          <select
            id="signup-diet"
            value={diet}
            onChange={(e) => setDiet(e.target.value as DietType)}
            className={INPUT_CLASSES}
          >
            {DIET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label} — {opt.description}
              </option>
            ))}
          </select>
        </FormField>

        <FormField
          id="signup-allergens"
          label="Declared allergens"
          error={fieldErrors.allergens}
          hint="Optional. Lowercase letters and underscores (e.g., peanut, tree_nuts, dairy)."
        >
          <div className="flex gap-2">
            <input
              id="signup-allergens"
              type="text"
              value={allergenInput}
              onChange={(e) => setAllergenInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addAllergen();
                }
              }}
              placeholder="e.g., peanut"
              className={INPUT_CLASSES}
            />
            <Button type="button" variant="secondary" size="md" onClick={addAllergen}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add
            </Button>
          </div>
          {allergens.length > 0 ? (
            <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Selected allergens">
              {allergens.map((item) => (
                <li
                  key={item}
                  className="inline-flex items-center gap-1.5 rounded-full border border-uncertain-border bg-uncertain-bg px-3 py-1 text-xs font-semibold text-uncertain"
                >
                  <span>{item}</span>
                  <button
                    type="button"
                    onClick={() => setAllergens((prev) => prev.filter((a) => a !== item))}
                    aria-label={`Remove ${item}`}
                    className="rounded-full hover:bg-card/60 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </FormField>

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? "Creating account…" : "Create account"}
          {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-line bg-surface/75 px-3.5 py-3 text-xs leading-relaxed text-ink-secondary">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden="true" />
        <span>
          Zuvi keeps your authentication token inside an <strong className="font-semibold text-cocoa">HttpOnly</strong> cookie and enforces your diet and allergens deterministically before ordering.
        </span>
      </div>

      <p className="mt-6 text-center text-sm text-ink-secondary">
        Already have an account?{" "}
        <Link
          href={nextPath === "/account" ? "/login" : `/login?next=${encodeURIComponent(nextPath)}`}
          className="font-semibold text-coral-deep underline underline-offset-4 hover:text-coral-hover"
        >
          Sign in
        </Link>
      </p>
    </Surface>
  );
}
