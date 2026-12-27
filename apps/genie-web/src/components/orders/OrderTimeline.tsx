import React from "react";
import { Check, ChefHat, Clock, HelpCircle, PackageCheck, Truck, XCircle } from "lucide-react";
import { getOrderStatusLabel, ORDER_LIFECYCLE_STAGES } from "@/lib/schemas/orders";

function formatShortTime(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleString("en-IN", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function getStageIcon(stage: string) {
  switch (stage.toUpperCase()) {
    case "PLACED":
      return <Clock className="h-4 w-4" aria-hidden="true" />;
    case "ACCEPTED":
      return <Check className="h-4 w-4" aria-hidden="true" />;
    case "PREPARING":
      return <ChefHat className="h-4 w-4" aria-hidden="true" />;
    case "OUT_FOR_DELIVERY":
      return <Truck className="h-4 w-4" aria-hidden="true" />;
    case "DELIVERED":
      return <PackageCheck className="h-4 w-4" aria-hidden="true" />;
    default:
      return <HelpCircle className="h-4 w-4" aria-hidden="true" />;
  }
}

interface OrderTimelineProps {
  currentStatus: string;
  stages?: string[];
  placedAt?: string | null;
  updatedAt?: string | null;
}

export function OrderTimeline({
  currentStatus,
  stages,
  placedAt,
  updatedAt,
}: OrderTimelineProps) {
  const upperStatus = currentStatus.toUpperCase();
  const stageList =
    stages && stages.length > 0 ? stages : [...ORDER_LIFECYCLE_STAGES];

  if (upperStatus === "CANCELLED") {
    const formattedPlaced = formatShortTime(placedAt);
    const formattedUpdated = formatShortTime(updatedAt);

    return (
      <div
        role="status"
        className="flex items-start gap-3.5 rounded-[var(--radius-md)] border border-block-border bg-block-bg/65 px-5 py-4"
      >
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-block-border bg-ivory text-block">
          <XCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="font-display text-lg font-medium text-block">
            Order Cancelled
          </p>
          <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
            This order was cancelled and will not proceed further.
          </p>
          <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-xs text-ink-muted">
            {formattedPlaced ? <span>Placed: {formattedPlaced}</span> : null}
            {formattedUpdated ? <span>Cancelled / updated: {formattedUpdated}</span> : null}
          </div>
        </div>
      </div>
    );
  }

  const activeIndex = stageList.findIndex(
    (s) => s.toUpperCase() === upperStatus
  );

  // Safely handle unexpected or future backend statuses without fabricating lifecycle steps.
  if (activeIndex === -1) {
    const formattedUpdated = formatShortTime(updatedAt);
    return (
      <div className="rounded-[var(--radius-md)] border border-line-strong bg-surface/65 px-5 py-4 text-sm">
        <div className="flex items-center gap-2.5 font-medium text-ink">
          <HelpCircle className="h-4.5 w-4.5 text-ink-muted" aria-hidden="true" />
          <span>Current status: {getOrderStatusLabel(currentStatus)}</span>
        </div>
        <p className="mt-1 text-xs text-ink-secondary">
          This status is not part of the standard 5-step timeline, so intermediate stages are not assumed.
        </p>
        {formattedUpdated ? (
          <p className="mt-1.5 text-xs text-ink-muted">Last updated: {formattedUpdated}</p>
        ) : null}
      </div>
    );
  }

  const formattedPlaced = formatShortTime(placedAt);
  const formattedUpdated = formatShortTime(updatedAt);

  return (
    <ol
      aria-label="Order progress timeline"
      className="grid gap-3 sm:grid-cols-5 sm:gap-2"
    >
      {stageList.map((stage, index) => {
        const isCompleted = index < activeIndex;
        const isCurrent = index === activeIndex;
        const isLast = index === stageList.length - 1;

        // Only show timestamps actually returned by the backend — never fabricate per-stage times.
        let timestamp: string | null = null;
        if (stage.toUpperCase() === "PLACED" && formattedPlaced) {
          timestamp = formattedPlaced;
        } else if (isCurrent && formattedUpdated) {
          timestamp = formattedUpdated;
        }

        const circleClasses = isCurrent
          ? "border-coral-deep bg-coral-deep text-card ring-4 ring-coral/25 shadow-[var(--shadow-coral)]"
          : isCompleted
            ? "border-pass bg-pass-bg text-pass"
            : "border-line-strong bg-ivory text-ink-muted";

        const labelClasses = isCurrent
          ? "text-coral-deep font-bold"
          : isCompleted
            ? "text-ink font-semibold"
            : "text-ink-muted";

        return (
          <li
            key={stage}
            aria-current={isCurrent ? "step" : undefined}
            className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:text-center"
          >
            {/* Desktop connecting hairline */}
            {!isLast ? (
              <span
                aria-hidden="true"
                className={`hidden sm:block sm:absolute sm:left-[calc(50%+1.4rem)] sm:right-[calc(-50%+1.4rem)] sm:top-5 sm:h-[2px] ${
                  isCompleted ? "bg-pass" : "bg-line"
                }`}
              />
            ) : null}

            <div
              className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition-colors ${circleClasses}`}
            >
              {isCompleted ? <Check className="h-4 w-4" aria-hidden="true" /> : getStageIcon(stage)}
            </div>

            <div className="min-w-0 pt-0.5 sm:pt-2">
              <p className={`text-xs sm:text-[13px] ${labelClasses}`}>
                {getOrderStatusLabel(stage)}
              </p>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                {isCurrent
                  ? timestamp ?? "Current stage"
                  : isCompleted
                    ? timestamp ?? "Completed"
                    : "Pending"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
