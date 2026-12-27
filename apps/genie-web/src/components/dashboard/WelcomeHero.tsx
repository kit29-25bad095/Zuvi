import React from "react";
import { ArrowRight, Search, ShieldCheck, Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FoodImage } from "@/components/ui/FoodImage";

export function WelcomeHero() {
  return (
    <section
      aria-labelledby="hero-heading"
      className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12"
    >
      <div>
        <div className="mb-6 flex flex-wrap items-center gap-2.5">
          <Badge variant="coral">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Think. Check. Order.
          </Badge>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 py-0.5 text-[11px] font-medium text-ink-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-pass" aria-hidden="true" />
            120 live restaurants · Neon PostgreSQL
          </span>
        </div>

        <h1
          id="hero-heading"
          className="font-display text-[2.5rem] font-medium leading-[1.04] tracking-[-0.035em] text-cocoa text-balance sm:text-[3.1rem] xl:text-[3.5rem]"
        >
          Crave boldly.{" "}
          <span className="block italic text-coral">Order with proof.</span>
        </h1>

        <p className="mt-6 max-w-xl text-[15px] leading-[1.7] text-ink-secondary sm:text-base">
          Zuvi pairs conversational AI discovery with deterministic safety checks —
          verifying your diet, declared allergens, budget, and kitchen availability
          before you ever hit place order.
        </p>

        {/* Signature conversational search entry */}
        <form action="/restaurants" method="GET" className="mt-8 max-w-xl">
          <label
            htmlFor="hero-discovery-search"
            className="mb-2 block text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted"
          >
            Search real kitchens, cuisines &amp; dishes
          </label>
          <div className="flex flex-col gap-2.5 rounded-[var(--radius-lg)] border border-line-strong bg-card p-2 shadow-[var(--shadow-card)] sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-coral"
                aria-hidden="true"
              />
              <input
                id="hero-discovery-search"
                name="q"
                type="search"
                placeholder="South Indian, dosa, Bengaluru…"
                aria-describedby="hero-search-note"
                className="h-12 w-full rounded-[var(--radius-sm)] bg-transparent pl-10 pr-2 text-sm text-cocoa placeholder:text-ink-muted/85 focus:outline-none focus-visible:outline-2 focus-visible:outline-coral-deep"
              />
            </div>
            <Button type="submit" size="lg" className="shrink-0 px-5">
              Explore menus
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          <p id="hero-search-note" className="mt-2.5 text-xs text-ink-muted">
            Backed by live Neon PostgreSQL records — zero mock listings or fabricated ratings.
          </p>
        </form>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <ButtonLink href="/assistant" variant="cocoa" size="md">
            <Sparkles className="h-4 w-4 text-saffron" aria-hidden="true" />
            Ask Zuvi AI
          </ButtonLink>
          <ButtonLink href="#trust" variant="secondary" size="md">
            <ShieldCheck className="h-4 w-4 text-coral" aria-hidden="true" />
            See Proof Before Place
          </ButtonLink>
        </div>
      </div>

      {/* Art-directed asymmetric hero composition */}
      <figure className="mx-auto w-full max-w-md lg:max-w-none">
        <div className="relative isolate mx-1.5 sm:mx-2.5">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2.5 -z-10 rotate-2 rounded-[26px] border border-coral/25 bg-surface shadow-[var(--shadow-soft)]"
          />
          <FoodImage
            src="/images/hero-bowl.jpg"
            alt="Handmade ceramic bowl of steaming saffron vegetable pulao with roasted cashews, curry leaves, crisp papad, and mint chutney"
            aspectClass="aspect-[4/4.25]"
            priority
            className="rounded-[var(--radius-lg)] border border-line-strong shadow-[var(--shadow-card)]"
          />
        </div>
        {/* Floating trust callout grounded in real architecture */}
        <div className="mt-4 flex items-center justify-between gap-3 rounded-[var(--radius-md)] border border-line-strong bg-card px-4 py-3 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-saffron-soft text-saffron-ink">
              <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-cocoa">
                Order Assurance Passport
              </p>
              <p className="text-[11px] text-ink-muted">
                Every preview audited across 6 deterministic checks
              </p>
            </div>
          </div>
          <span className="shrink-0 rounded-full bg-coral-soft px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-coral-deep">
            OAE
          </span>
        </div>
        <figcaption className="mt-2.5 flex items-center justify-between text-[11px] text-ink-muted">
          <span>Editorial showcase photograph</span>
          <span>Not a live menu listing</span>
        </figcaption>
      </figure>
    </section>
  );
}
