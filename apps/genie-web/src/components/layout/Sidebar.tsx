import React from "react";
import { BookOpen, Compass, MessageSquareText, ShieldCheck } from "lucide-react";

const SECTION_LINKS = [
  { href: "#discover", label: "Explore", icon: Compass },
  { href: "#trust", label: "Proof Before Place", icon: ShieldCheck },
  { href: "#assistant", label: "Ask Zuvi AI", icon: MessageSquareText },
  { href: "#principles", label: "Safety Note", icon: BookOpen },
];

export function Sidebar() {
  return (
    <aside
      aria-label="Page sections"
      className="hidden xl:block w-48 shrink-0 pt-2"
    >
      <div className="sticky top-24 z-10 max-h-[calc(100vh-7rem)] overflow-y-auto space-y-5 pb-4">
        <div>
          <p className="mb-2.5 px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-ink-muted">
            On this page
          </p>
          <ul className="space-y-1">
            {SECTION_LINKS.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="flex items-center gap-2.5 rounded-full px-3 py-2 text-[13px] font-medium text-ink-secondary transition-colors hover:bg-surface hover:text-coral-deep"
                  >
                    <Icon className="h-3.5 w-3.5 text-coral" aria-hidden="true" />
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-[var(--radius-md)] border border-coral/25 bg-coral-soft/70 p-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-coral-deep">
            Safety Guarantee
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            Deterministic backend checks verify diet, allergens, budget, and
            availability before any order can be confirmed.
          </p>
        </div>
      </div>
    </aside>
  );
}
