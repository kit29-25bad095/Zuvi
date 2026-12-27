import React from "react";

export const INPUT_CLASSES =
  "min-h-[44px] w-full rounded-[var(--radius-sm)] border border-line-strong bg-card px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted/85 transition-colors hover:border-coral/50 focus:border-coral-deep focus:outline-none focus-visible:outline-2 focus-visible:outline-coral-deep focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:bg-surface/70 disabled:text-ink-muted";

interface FormFieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: React.ReactNode;
}

export function FormField({
  id,
  label,
  hint,
  error,
  required,
  children,
}: FormFieldProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold text-cocoa">
        {label}
        {required ? (
          <span className="ml-1 text-coral-deep" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-block">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-ink-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function InlineBanner({
  tone,
  title,
  message,
  onDismiss,
}: {
  tone: "success" | "error" | "warning";
  title?: string;
  message: string;
  onDismiss?: () => void;
}) {
  const styles =
    tone === "success"
      ? "border-pass-border bg-pass-bg text-pass"
      : tone === "warning"
        ? "border-uncertain-border bg-uncertain-bg text-uncertain"
        : "border-block-border bg-block-bg text-block";

  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={`flex items-start justify-between gap-3 rounded-[var(--radius-md)] border px-4 py-3 text-sm ${styles}`}
    >
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        <p className="leading-relaxed text-ink">{message}</p>
      </div>
      {onDismiss ? (
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold text-ink-secondary hover:bg-card/80 cursor-pointer"
        >
          Dismiss
        </button>
      ) : null}
    </div>
  );
}
