import React from "react";
import { AlertCircle } from "lucide-react";

export function EmptyState({
  icon,
  title,
  description,
  action,
  headingLevel = "h1",
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  headingLevel?: "h1" | "h2" | "h3";
}) {
  const Heading = headingLevel;
  return (
    <div className="flex flex-col items-center justify-center rounded-[var(--radius-lg)] border border-dashed border-line-strong bg-card/80 px-6 py-12 text-center shadow-[var(--shadow-soft)]">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full border border-coral/20 bg-coral-soft text-coral-deep">
        {icon}
      </div>
      <Heading className="font-display text-2xl font-medium tracking-[-0.02em] text-cocoa">
        {title}
      </Heading>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
        {description}
      </p>
      {action ? <div className="mt-6">{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Something went wrong",
  description,
  action,
}: {
  title?: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3.5 rounded-[var(--radius-md)] border border-block-border bg-block-bg px-5 py-4 text-left"
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-block" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-block">{title}</p>
        <p className="mt-0.5 text-sm leading-relaxed text-ink-secondary">{description}</p>
        {action ? <div className="mt-3">{action}</div> : null}
      </div>
    </div>
  );
}

export function LoadingSkeleton({ className = "h-4 w-full" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-[var(--radius-sm)] bg-surface-deep/90 ${className}`}
    />
  );
}
