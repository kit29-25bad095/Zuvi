import React from "react";
import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { ZuviLogo } from "@/components/brand/ZuviLogo";

export function Footer() {
  return (
    <footer className="mt-24 bg-cocoa text-card">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <ZuviLogo showTagline tone="light" />
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-surface/85">
              Make food irresistible. Make trust visible. Make ordering effortless.
              Every cart is checked deterministically against your rules before you
              decide to place an order.
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border border-saffron/35 bg-cocoa-hover/70 px-3.5 py-1.5 text-xs font-medium text-saffron">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Proof Before Place · Deterministic OAE
            </div>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-saffron">
              Explore
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-surface/85">
              <li>
                <Link href="/restaurants" className="hover:text-card transition-colors">
                  Food Discovery
                </Link>
              </li>
              <li>
                <Link href="/assistant" className="hover:text-card transition-colors">
                  Ask Zuvi Assistant
                </Link>
              </li>
              <li>
                <Link href="/#trust" className="hover:text-card transition-colors">
                  How Trust Works
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-card transition-colors">
                  My Orders
                </Link>
              </li>
              <li>
                <Link href="/preferences" className="hover:text-card transition-colors">
                  Constraint Ledger
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-saffron">
              Trust &amp; Control
            </h2>
            <ul className="mt-4 space-y-2.5 text-sm text-surface/80">
              <li>Explicit user approval for placement</li>
              <li>Extra check for orders above ₹2,000</li>
              <li>Simulated order tracking disclosed</li>
              <li>Not a medical certification</li>
            </ul>
          </div>
        </div>

        <div className="my-9 h-px w-full bg-card/15" />

        <div className="flex flex-col gap-3 text-xs text-surface/75 sm:flex-row sm:items-center sm:justify-between">
          <p>
            Allergen safety notice: missing allergen metadata is never treated as
            proof that a dish is safe.
          </p>
          <p className="shrink-0 font-semibold text-card">
            Zuvi<span className="text-coral">.</span> · Think. Check. Order.
          </p>
        </div>
      </div>
    </footer>
  );
}
