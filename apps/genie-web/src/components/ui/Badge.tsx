import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";

type BadgeVariant =
  | "neutral"
  | "sage"
  | "coral"
  | "saffron"
  | "terracotta"
  | "pass"
  | "uncertain"
  | "block";

const BADGE_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-surface text-ink-secondary border-line",
  sage: "bg-coral-soft text-coral-deep border-coral/25",
  coral: "bg-coral-soft text-coral-deep border-coral/30",
  saffron: "bg-saffron-soft text-saffron-ink border-saffron-border",
  terracotta: "bg-coral-soft text-coral-deep border-coral/30",
  pass: "bg-pass-bg text-pass border-pass-border",
  uncertain: "bg-uncertain-bg text-uncertain border-uncertain-border",
  block: "bg-block-bg text-block border-block-border",
};

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

export function Badge({ variant = "neutral", children, className = "" }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.04em] uppercase whitespace-nowrap ${BADGE_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function StatusIndicator({ status }: { status: "PASS" | "UNCERTAIN" | "BLOCK" }) {
  if (status === "PASS") {
    return (
      <Badge variant="pass">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        Pass
      </Badge>
    );
  }
  if (status === "UNCERTAIN") {
    return (
      <Badge variant="uncertain">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Uncertain
      </Badge>
    );
  }
  return (
    <Badge variant="block">
      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
      Block
    </Badge>
  );
}

export function PreviewTag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 py-0.5 text-[11px] font-medium text-ink-secondary">
      <Info className="h-3 w-3 text-coral" aria-hidden="true" />
      {children}
    </span>
  );
}
