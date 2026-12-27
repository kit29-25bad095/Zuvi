"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  LogOut,
  Menu,
  MessageSquareText,
  Package,
  ShoppingBag,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { useCart } from "@/components/cart/CartProvider";
import { ZuviLogo } from "@/components/brand/ZuviLogo";
import type { NavItem } from "@/lib/types";

export const ZUVI_NAV_ITEMS: readonly NavItem[] = [
  { id: "discover", label: "Discover", href: "/restaurants", implemented: true },
  { id: "assistant", label: "Ask Zuvi", href: "/assistant", implemented: true },
  { id: "orders", label: "My Orders", href: "/orders", implemented: true },
  { id: "preferences", label: "Preferences", href: "/preferences", implemented: true },
  { id: "cart", label: "Cart", href: "/cart", implemented: true },
  { id: "account", label: "Account", href: "/account", implemented: true },
];

function getNavIcon(id: string) {
  switch (id) {
    case "discover":
      return <Compass className="h-4 w-4" aria-hidden="true" />;
    case "assistant":
      return <MessageSquareText className="h-4 w-4" aria-hidden="true" />;
    case "orders":
      return <Package className="h-4 w-4" aria-hidden="true" />;
    case "preferences":
      return <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />;
    case "cart":
      return <ShoppingBag className="h-4 w-4" aria-hidden="true" />;
    case "account":
    default:
      return <User className="h-4 w-4" aria-hidden="true" />;
  }
}

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { status, user, profile, logout } = useAuth();
  const { itemCount } = useCart();

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const displayName =
    profile?.fullName?.trim() || (user?.email ? user.email.split("@")[0] : "Account");

  async function handleLogout() {
    setMobileOpen(false);
    await logout();
    router.push("/");
  }

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-ivory">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link
          href="/"
          className="shrink-0 rounded-[var(--radius-sm)] py-1"
          aria-label="Zuvi home"
        >
          <ZuviLogo size="sm" />
        </Link>

        {/* Desktop navigation — switches at lg (1024px) to eliminate tablet 768px overflow */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-1 lg:flex"
        >
          {ZUVI_NAV_ITEMS.filter((item) => item.id !== "cart" && item.id !== "account").map(
            (item) => {
              const isActive =
                item.id === "discover"
                  ? pathname.startsWith("/restaurants")
                  : pathname.startsWith(item.href);

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-coral-soft text-coral-deep font-semibold"
                      : "text-ink-secondary hover:bg-surface hover:text-cocoa"
                  }`}
                >
                  <span className={isActive ? "text-coral" : "text-ink-muted"}>
                    {getNavIcon(item.id)}
                  </span>
                  {item.label}
                </Link>
              );
            }
          )}
          <Link
            href="/#trust"
            className="inline-flex min-h-[40px] items-center whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-cocoa"
          >
            How Trust Works
          </Link>
        </nav>

        {/* Desktop right utility actions */}
        <div className="hidden items-center gap-2.5 lg:flex">
          <Link
            href="/cart"
            aria-label={itemCount > 0 ? `Cart (${itemCount} items)` : "Cart"}
            className={`inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-sm font-semibold transition-colors ${
              pathname.startsWith("/cart") || pathname.startsWith("/checkout")
                ? "border-coral bg-coral-soft text-coral-deep"
                : "border-line-strong bg-card text-cocoa hover:bg-surface"
            }`}
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            <span>Cart</span>
            {itemCount > 0 ? (
              <span className="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-bold leading-none text-card">
                {itemCount}
              </span>
            ) : null}
          </Link>

          {status === "authenticated" ? (
            <Link
              href="/account"
              className={`inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-semibold transition-colors ${
                pathname.startsWith("/account")
                  ? "border-cocoa bg-cocoa text-card"
                  : "border-cocoa/20 bg-surface text-cocoa hover:bg-cocoa hover:text-card"
              }`}
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[120px] truncate">{displayName}</span>
            </Link>
          ) : (
            <Link
              href="/login"
              className="inline-flex min-h-[40px] items-center gap-2 whitespace-nowrap rounded-full border border-coral-deep bg-coral-deep px-4 text-sm font-semibold text-card shadow-[var(--shadow-coral)] transition-colors hover:bg-coral-hover"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>{status === "loading" ? "Account" : "Sign in"}</span>
            </Link>
          )}
        </div>

        {/* Mobile & Tablet compact bar (< lg / 1024px) */}
        <div className="flex items-center gap-2 lg:hidden">
          <Link
            href="/cart"
            aria-label={itemCount > 0 ? `Cart (${itemCount} items)` : "Cart"}
            className="relative inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-card text-cocoa transition-colors hover:bg-surface"
          >
            <ShoppingBag className="h-4.5 w-4.5" aria-hidden="true" />
            {itemCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 inline-flex min-w-[1.2rem] items-center justify-center rounded-full bg-coral px-1 py-0.5 text-[10px] font-bold leading-none text-card">
                {itemCount}
              </span>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-expanded={mobileOpen}
            aria-controls="mobile-nav-panel"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line-strong bg-card text-cocoa transition-colors hover:bg-surface cursor-pointer"
          >
            {mobileOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet navigation drawer */}
      {mobileOpen ? (
        <nav
          id="mobile-nav-panel"
          aria-label="Mobile navigation"
          className="border-t border-line bg-card px-5 py-4 shadow-[var(--shadow-card)] lg:hidden"
        >
          <ul className="mx-auto max-w-xl space-y-1">
            {ZUVI_NAV_ITEMS.map((item) => {
              const targetHref =
                item.id === "account" && status !== "authenticated"
                  ? "/login"
                  : item.href;
              const isActive =
                item.id === "discover"
                  ? pathname.startsWith("/restaurants")
                  : pathname.startsWith(item.href);
              const label =
                item.id === "account" && status !== "authenticated"
                  ? "Sign in"
                  : item.id === "account"
                    ? displayName
                    : item.id === "cart" && itemCount > 0
                      ? `Cart (${itemCount})`
                      : item.label;

              return (
                <li key={item.id}>
                  <Link
                    href={targetHref}
                    onClick={() => setMobileOpen(false)}
                    className={`flex min-h-[44px] items-center justify-between rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                      isActive
                        ? "bg-coral-soft text-coral-deep"
                        : "text-cocoa hover:bg-surface"
                    }`}
                  >
                    <span className="inline-flex items-center gap-3">
                      <span className={isActive ? "text-coral" : "text-ink-muted"}>
                        {getNavIcon(item.id)}
                      </span>
                      {label}
                    </span>
                  </Link>
                </li>
              );
            })}

            {status === "authenticated" ? (
              <li>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex min-h-[44px] w-full items-center gap-3 rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm font-semibold text-block transition-colors hover:bg-block-bg cursor-pointer"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </button>
              </li>
            ) : null}

            <li className="mt-2 border-t border-line pt-2">
              <Link
                href="/#trust"
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[44px] items-center rounded-[var(--radius-sm)] px-3.5 py-2.5 text-sm font-medium text-ink-secondary hover:bg-surface"
              >
                How Trust Works
              </Link>
            </li>
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
