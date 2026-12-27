"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, EyeOff, ShieldCheck } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { Button } from "@/components/ui/Button";
import { FormField, InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { Surface } from "@/components/ui/Surface";
import {
  loginSchema,
  sanitizeRedirectPath,
  type BffErrorPayload,
  type ZuviProfile,
  type ZuviUser,
} from "@/lib/schemas/account";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = sanitizeRedirectPath(searchParams.get("next"), "/account");
  const { applyAuthenticatedUser, sessionMessage, clearSessionMessage } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});
    clearSessionMessage();

    const parsed = loginSchema.safeParse({ email, password });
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
      const response = await fetch("/api/auth/login", {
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
        setFormError(
          err?.message || "Could not sign you in. Please check your email and password."
        );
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
          Welcome back
        </p>
        <h1 className="mt-1.5 font-display text-3xl font-medium tracking-[-0.025em] text-cocoa">
          Sign in to Zuvi
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
          Access your dietary profile, saved addresses, and persistent constraint ledger.
        </p>
      </div>

      <div className="space-y-4">
        {sessionMessage ? (
          <InlineBanner
            tone="warning"
            title="Session ended"
            message={sessionMessage}
            onDismiss={clearSessionMessage}
          />
        ) : null}

        {formError ? <InlineBanner tone="error" message={formError} /> : null}
      </div>

      <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
        <FormField id="login-email" label="Email address" error={fieldErrors.email} required>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={Boolean(fieldErrors.email)}
            aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
            placeholder="you@example.com"
            className={INPUT_CLASSES}
          />
        </FormField>

        <FormField id="login-password" label="Password" error={fieldErrors.password} required>
          <div className="relative">
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
              placeholder="Enter your password"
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
        </FormField>

        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting ? "Signing in…" : "Sign in"}
          {!submitting ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
        </Button>
      </form>

      <div className="mt-6 flex items-start gap-2.5 rounded-[var(--radius-sm)] border border-line bg-surface/75 px-3.5 py-3 text-xs leading-relaxed text-ink-secondary">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-coral" aria-hidden="true" />
        <span>
          Sessions are stored in a server-managed <strong className="font-semibold text-cocoa">HttpOnly</strong> cookie — never in browser storage.
        </span>
      </div>

      <p className="mt-6 text-center text-sm text-ink-secondary">
        New to Zuvi?{" "}
        <Link
          href={nextPath === "/account" ? "/signup" : `/signup?next=${encodeURIComponent(nextPath)}`}
          className="font-semibold text-coral-deep underline underline-offset-4 hover:text-coral-hover"
        >
          Create an account
        </Link>
      </p>
    </Surface>
  );
}
