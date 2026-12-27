"use client";

import React, { useState } from "react";
import { UtensilsCrossed } from "lucide-react";

interface FoodImageProps {
  src: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  priority?: boolean;
}

export function FoodImage({
  src,
  alt,
  aspectClass = "aspect-[4/3]",
  className = "",
  priority = false,
}: FoodImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex ${aspectClass} w-full flex-col items-center justify-center gap-2 rounded-[var(--radius-md)] border border-line bg-surface text-sage ${className}`}
      >
        <UtensilsCrossed className="h-7 w-7 opacity-70" aria-hidden="true" />
        <span className="text-xs font-medium text-ink-muted">Image unavailable</span>
      </div>
    );
  }

  return (
    <div
      className={`overflow-hidden rounded-[var(--radius-md)] bg-surface ${aspectClass} w-full ${className}`}
    >
      <img
        src={src}
        alt={alt}
        loading={priority ? "eager" : "lazy"}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-transform duration-500 ease-out hover:scale-[1.02]"
      />
    </div>
  );
}
