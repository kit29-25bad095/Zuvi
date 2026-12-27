import React from "react";

interface ZuviLogoProps {
  showTagline?: boolean;
  tone?: "dark" | "light";
  size?: "sm" | "md";
}

export function ZuviLogo({
  showTagline = false,
  tone = "dark",
  size = "md",
}: ZuviLogoProps) {
  const isLight = tone === "light";
  const textColor = isLight ? "text-card" : "text-cocoa";
  const subColor = isLight ? "text-surface" : "text-ink-muted";
  const markSize = size === "sm" ? 28 : 34;
  const wordSize = size === "sm" ? "text-[1.35rem]" : "text-[1.6rem]";

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      {/* Signature Tomato Coral bowl + Saffron Gold spark + check mark */}
      <svg
        width={markSize}
        height={markSize}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M5 17.5C5 24.4 10.6 30 17.5 30H18.5C25.4 30 31 24.4 31 17.5H5Z"
          fill={isLight ? "var(--bg-card)" : "var(--brand-coral)"}
        />
        <path
          d="M12.6 22.3L16.1 25.6L23.4 18.8"
          stroke={isLight ? "var(--brand-cocoa)" : "var(--bg-card)"}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx="18"
          cy="10"
          r="3.2"
          fill="var(--accent-saffron)"
        />
        <path
          d="M23.5 6.8C24.2 8.7 25.6 9.8 27.6 10.2C25.6 10.7 24.3 11.9 23.5 13.7C22.8 11.9 21.5 10.7 19.5 10.2C21.5 9.8 22.8 8.7 23.5 6.8Z"
          fill={isLight ? "var(--accent-saffron)" : "var(--brand-cocoa)"}
        />
      </svg>
      <span className="flex flex-col leading-none">
        <span
          className={`font-display ${wordSize} font-semibold tracking-[-0.03em] ${textColor}`}
        >
          Zuvi
          <span className="text-coral" aria-hidden="true">
            .
          </span>
        </span>
        {showTagline ? (
          <span
            className={`mt-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${subColor}`}
          >
            Think. Check. Order.
          </span>
        ) : null}
      </span>
    </span>
  );
}
