import React from "react";
import { ArrowRight, Compass, MapPin, SlidersHorizontal } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { FoodImage } from "@/components/ui/FoodImage";
import { Surface } from "@/components/ui/Surface";

const DISCOVERY_FRAMES = [
  {
    src: "/images/editorial-south-indian.jpg",
    alt: "Crisp golden masala dosa on a speckled stoneware plate with coconut chutney and sambar in matte ceramic bowls",
    caption: "Regional kitchens",
    note: "Filter live restaurants by city, cuisine, open hours, rating, and price band.",
  },
  {
    src: "/images/editorial-bowl.jpg",
    alt: "Roasted paneer tikka and seasonal vegetables garnished with fresh coriander on matte cream stoneware",
    caption: "Transparent dish metadata",
    note: "Vegetarian, Jain-friendly, spice level, and allergen metadata status shown side by side.",
  },
];

export function DiscoveryPreview() {
  return (
    <section id="discover" aria-labelledby="discover-heading" className="scroll-mt-24 pt-24">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-coral-deep">
            Discovery
          </p>
          <h2
            id="discover-heading"
            className="mt-1.5 font-display text-3xl font-medium tracking-[-0.025em] text-cocoa sm:text-[2.25rem]"
          >
            Built for warm, deliberate browsing
          </h2>
        </div>
        <Badge variant="saffron" className="w-fit shrink-0 self-start sm:self-auto">
          3,000 live dishes
        </Badge>
      </div>

      {/* Balanced two-column editorial imagery */}
      <div className="mt-8 grid items-stretch gap-6 md:grid-cols-2">
        {DISCOVERY_FRAMES.map((frame) => (
          <Surface
            key={frame.src}
            tone="card"
            padded={false}
            className="group flex h-full flex-col overflow-hidden rounded-[var(--radius-lg)] transition-shadow duration-200 hover:shadow-[var(--shadow-card)]"
          >
            <FoodImage
              src={frame.src}
              alt={frame.alt}
              aspectClass="aspect-[16/10]"
              className="rounded-none border-b border-line"
            />
            <div className="flex flex-1 flex-col p-6">
              <p className="font-display text-xl font-medium text-cocoa">{frame.caption}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                {frame.note}
              </p>
            </div>
          </Surface>
        ))}
      </div>

      {/* Editorial CTA strip */}
      <div className="mt-6 flex flex-col items-start justify-between gap-5 rounded-[var(--radius-lg)] border border-line-strong bg-surface p-6 sm:flex-row sm:items-center sm:p-8">
        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-card text-coral-deep border border-coral/20 shadow-[var(--shadow-soft)]">
            <Compass className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="font-display text-xl font-medium text-cocoa">
              Browse the live restaurant &amp; menu catalogue
            </h3>
            <p className="mt-1 max-w-lg text-sm leading-relaxed text-ink-secondary">
              Real Neon PostgreSQL records with instant dietary, spice, open-status, and allergen metadata filters.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs font-medium text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-coral" aria-hidden="true" />
                6 Indian cities
              </span>
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontal className="h-3.5 w-3.5 text-coral" aria-hidden="true" />
                Honest allergen status
              </span>
            </div>
          </div>
        </div>
        <ButtonLink href="/restaurants" size="md" className="shrink-0">
          Open catalogue
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </ButtonLink>
      </div>
    </section>
  );
}
