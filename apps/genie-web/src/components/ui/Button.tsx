import React from "react";
import Link from "next/link";

type ButtonVariant = "primary" | "secondary" | "ghost" | "terracotta" | "cocoa";
type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-coral-deep text-card border border-coral-deep shadow-[var(--shadow-coral)] hover:bg-coral-hover active:translate-y-px disabled:opacity-50 disabled:shadow-none disabled:pointer-events-none",
  cocoa:
    "bg-cocoa text-card border border-cocoa hover:bg-cocoa-hover active:translate-y-px disabled:opacity-50 disabled:pointer-events-none",
  secondary:
    "bg-card text-cocoa border border-line-strong hover:bg-surface hover:border-cocoa/35 active:translate-y-px disabled:opacity-50 disabled:pointer-events-none",
  ghost:
    "bg-transparent text-ink-secondary border border-transparent hover:bg-surface hover:text-cocoa disabled:opacity-50 disabled:pointer-events-none",
  terracotta:
    "bg-block text-card border border-block hover:opacity-92 active:translate-y-px disabled:opacity-50 disabled:pointer-events-none",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[38px] px-3.5 text-[13px] gap-1.5",
  md: "min-h-[44px] px-5 text-sm gap-2",
  lg: "min-h-[48px] px-6 text-[15px] gap-2",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center rounded-full font-semibold transition-all duration-150 cursor-pointer ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    />
  );
}

export interface ButtonLinkProps extends React.AnchorHTMLAttributes<HTMLAnchorElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  href: string;
}

export function ButtonLink({
  variant = "primary",
  size = "md",
  className = "",
  href,
  ...props
}: ButtonLinkProps) {
  const classes = `inline-flex items-center justify-center rounded-full font-semibold transition-all duration-150 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`;
  if (href.startsWith("/") && !href.startsWith("//")) {
    return <Link href={href} className={classes} {...props} />;
  }
  return <a href={href} className={classes} {...props} />;
}
