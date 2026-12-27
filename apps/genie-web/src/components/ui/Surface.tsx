import React from "react";

interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  tone?: "card" | "sand" | "ivory" | "cocoa" | "coral";
  padded?: boolean;
}

const TONES = {
  card: "bg-card border border-line shadow-[var(--shadow-soft)]",
  sand: "bg-surface border border-line",
  ivory: "bg-ivory border border-line",
  cocoa: "bg-cocoa border border-cocoa-hover text-card shadow-[var(--shadow-card)]",
  coral: "bg-coral-soft border border-coral/25",
};

export function Surface({
  tone = "card",
  padded = true,
  className = "",
  ...props
}: SurfaceProps) {
  return (
    <div
      className={`rounded-[var(--radius-md)] ${TONES[tone]} ${padded ? "p-6" : ""} ${className}`}
      {...props}
    />
  );
}
