import React from "react";
import { UtensilsCrossed } from "lucide-react";

function getToneForLabel(label: string): string {
  const key = label.toLowerCase();
  if (key.includes("south") || key.includes("healthy")) {
    return "bg-saffron-soft/80 border-saffron-border/70 text-saffron-ink";
  }
  if (key.includes("biryani") || key.includes("north") || key.includes("street")) {
    return "bg-coral-soft/85 border-coral/25 text-coral-deep";
  }
  if (key.includes("sea") || key.includes("chinese")) {
    return "bg-surface border-line-strong/80 text-cocoa";
  }
  return "bg-cocoa-soft/90 border-line-strong/70 text-cocoa";
}

interface CatalogFallbackThumbProps {
  label: string;
  code: string;
  compact?: boolean;
}

/**
 * Designed typographic fallback used whenever the Neon dataset does not store
 * an image URL for a restaurant or dish. Avoids fabricating fake photography.
 */
export function CatalogFallbackThumb({
  label,
  code,
  compact = false,
}: CatalogFallbackThumbProps) {
  const tone = getToneForLabel(label);

  return (
    <div
      className={`passport-pattern flex items-center justify-between border-b px-4 sm:px-5 ${
        compact ? "py-3" : "py-4"
      } ${tone}`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-current/20 bg-card/90 shadow-xs">
          <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
        </div>
        <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em]">
          {label}
        </p>
      </div>
      <span className="shrink-0 rounded-full border border-current/15 bg-card/80 px-2.5 py-0.5 font-mono text-[10px] font-medium text-ink-muted">
        {code}
      </span>
    </div>
  );
}
