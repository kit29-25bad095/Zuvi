# Phase 6.9.1.1 — Visual Acceptance Review

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent  
**Review Type:** Read-only pixel-level visual acceptance review (no source files, backend, database, configuration, or Git state modified)  
**Servers:** Started locally (`commerce-api` `:4000`, `mcp-server` `:4100`, `genie-web` `:3000` with `COMMERCE_API_URL` and `MCP_SERVER_URL`), captured fresh screenshots, and **all 3 temporary servers were stopped cleanly**.  
**Baseline Reviewed:** [PHASE_6_9_1_PREMIUM_UI_REDESIGN_REPORT.md](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/PHASE_6_9_1_PREMIUM_UI_REDESIGN_REPORT.md)

**Overall Verdict:** **APPROVE WITH TARGETED POLISH** — The Warm Gastronomic Modernism identity (`Vanilla Cream #FFF5E9`, `Tomato Coral #E85D3F/#C44024`, `Roasted Cocoa #542C25`, `Saffron Gold #F2B84B`, `Fraunces` + `DM Sans`) is warm, appetizing, distinctive, and genuinely far beyond a generic SaaS template. However, pixel inspection surfaced **3 high-priority visual/contrast/layout defects**, **2 medium polish items**, and an **honest coverage gap** on authenticated Checkout/OAP and Orders views.

---

## 1. Fresh Screenshot Inventory

> [!NOTE]
> All screenshots below were captured fresh against the live rebuilt app at `http://localhost:3000` (HTTP `200`, zero console errors; 5 aborted Next.js `_rsc` link prefetches when navigating off `/restaurants`). No accounts were created, no forms submitted, and no Neon records mutated.

| View | Viewport | File Path |
| --- | --- | --- |
| Homepage Hero | `1440×900` | [step_10_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_10_shot_1.png) |
| Homepage Discovery Preview | `1440×900` | [step_14_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_14_shot_1.png) |
| Homepage Proof / Sample Passport (`#trust`) | `1440×900` | [step_14_shot_2.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_14_shot_2.png) |
| Homepage Roasted Cocoa Assistant Band | `1440×900` | [step_14_shot_3.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_14_shot_3.png) |
| Homepage Footer + Bottom Scroll | `1440×900` | [step_14_shot_4.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_14_shot_4.png) |
| Homepage Hero | `390×844` | [step_20_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_20_shot_1.png) |
| Homepage Mid-scroll | `390×844` | [step_20_shot_2.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_20_shot_2.png) |
| Homepage Footer | `390×844` | [step_20_shot_4.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_20_shot_4.png) |
| Restaurant Discovery (`/restaurants`) | `1440×900` | [step_26_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_26_shot_1.png) |
| Restaurant Details Banner (`/restaurants/R001`) | `1440×900` | [step_30_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_30_shot_1.png) |
| Restaurant Menu Dish Cards (`/restaurants/R001`) | `1440×900` | [step_30_shot_2.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_30_shot_2.png) |
| AI Assistant Top (`/assistant`) | `1440×900` | [step_36_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_36_shot_1.png) |
| AI Assistant Composer (`/assistant`) | `1440×900` | [step_38_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_38_shot_1.png) |
| Login Mobile (`/login`) | `390×844` | [step_44_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_44_shot_1.png) |
| Signup Mobile Top (`/signup`) | `390×844` | [step_46_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_46_shot_1.png) |
| Signup Mobile Lower (`/signup`) | `390×844` | [step_51_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_51_shot_1.png) |
| Checkout Unauth Gate (`/checkout`) | `1440×900` | [step_40_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_40_shot_1.png) |
| Orders Unauth Gate (`/orders`) | `1440×900` | [step_42_shot_1.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/browser_sandbox/screenshots/step_42_shot_1.png) |

**Host-Verified Latest Screenshot (`BROWSER_HOST_FACTS`):** [final_step_51.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/34b650fc-932f-49d4-b316-80982824c040/browser_evidence/e81e2c3a-475e-4a46-a11e-c764cfa97bf8/final_step_51.png) (`/signup` mobile lower half).

> [!IMPORTANT]
> **Authenticated Checkout (Live OAP) & Orders Status:** No pre-existing authenticated session exists in the local browser, and this review strictly prohibits creating accounts, placing orders, or fabricating assurance results. Therefore, `/checkout` and `/orders` could only be visually inspected in their **unauthenticated gate** states. The Order Assurance verification card layout *was* visually evaluated via the live homepage `#trust` section (`step_14_shot_2.png`).

---

## 2. Page-by-Page Design Scorecard (1–10)

| Page / View | Visual Attractiveness | Brand Originality | Typography | Layout Composition | Colour Consistency | Food Presentation | Trust Communication | Responsive Usability | Avg |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Homepage Desktop** (`/` `1440×900`) | 8.5 | 9.0 | 8.5 | 7.5 | 8.0 | 9.5 | 9.5 | 8.0 | **8.6** |
| **Homepage Mobile** (`/` `390×844`) | 9.0 | 9.0 | 9.0 | 8.5 | 8.5 | 9.5 | 9.0 | 8.5 | **8.9** |
| **Restaurant Discovery** (`/restaurants`) | 7.5 | 7.5 | 8.5 | 8.0 | 9.0 | 5.5\* | 8.5 | 8.5 | **7.9** |
| **Restaurant Details & Menu** (`/restaurants/R001`) | 8.0 | 8.0 | 8.5 | 8.5 | 9.0 | 5.5\* | 9.5 | 8.5 | **8.2** |
| **AI Assistant** (`/assistant` unauth) | 7.5 | 8.0 | 8.5 | 7.0 | 9.0 | N/A | 9.5 | 8.5 | **8.3** |
| **Login Mobile** (`/login` `390×844`) | 9.0 | 8.5 | 9.0 | 9.0 | 9.5 | N/A | 9.0 | 9.5 | **9.1** |
| **Signup Mobile** (`/signup` `390×844`) | 8.5 | 8.5 | 9.0 | 8.5 | 9.5 | N/A | 9.0 | 9.0 | **8.9** |
| **Checkout Gate + `#trust` OAP Concept** | 8.0 | 8.5 | 8.5 | 7.5 | 9.0 | N/A | 9.5 | 8.5 | **8.5** |
| **Orders Gate** (`/orders` unauth) | 7.5 | 7.5 | 8.5 | 7.5 | 9.0 | N/A | 8.5 | 8.5 | **8.1** |

*\*Food Presentation on `/restaurants` and `/restaurants/R001` is scored honestly based on real Neon dataset constraints (zero stored dish/restaurant photos). The editorial photography on `/` is **9.5/10**.*

---

## 3. Specific Defects & Honest Critique

### High Priority (Fix Before Final Competition Polish)

1. **Low-contrast `"GEMINI + MCP"` pill on Roasted Cocoa Assistant card (`step_14_shot_3.png`)**
   - *Where:* `AssistantIntroSection.tsx` (Homepage `#assistant` band).
   - *Issue:* Dark muted text over a translucent dark brown badge sitting on `#542C25` Roasted Cocoa is barely legible (fails WCAG AA contrast).
   - *Fix:* Style with Saffron/Cream light-on-dark tokens (e.g., `border-saffron/40 bg-saffron/15 text-saffron` or `text-ivory/90 bg-card/10`).

2. **Sticky right rail (`ON THIS PAGE`) clips under the sticky top navbar at bottom scroll (`step_14_shot_4.png`)**
   - *Where:* `apps/genie-web/src/components/layout/Sidebar.tsx` / Homepage layout wrapper.
   - *Issue:* At max bottom scroll on `1440×900`, the `"ON THIS PAGE"` heading slides up under the translucent sticky navbar and `"Explore"` is clipped. Also, this ~240px rail compresses the hero column on desktop, causing the next two issues.
   - *Fix:* Ensure proper sticky offset (`sticky top-24 self-start`) and keep the rail from entering the header stacking context (`z-10` below header `z-40`). Optionally widen the homepage content column so hero typography and search breathe better.

3. **Hero search placeholder still truncates on desktop `1440×900` (`step_10_shot_1.png`)**
   - *Where:* `WelcomeHero.tsx` (search `<input>` inside `flex-row`).
   - *Issue:* At `219.55px` width, `"South Indian, dosa, Bengaluru…"` cuts to `"South Indian, dosa, Ben"` right before `"Explore menus →"`. It also forces `"Crave boldly. Order with proof."` onto **3 lines** instead of **2 crisp editorial lines**.
   - *Fix:* Give the hero column more width (narrow/drop the right rail above the fold, or change `"Explore menus"` button padding/label to `"Explore"`), or shorten placeholder to `"Search cuisine or dish…"`.

### Medium Priority (Craft & Anti-Template Polish)

4. **Repetitive `"No photo in dataset"` debug copy across all 12 restaurant cards (`step_26_shot_1.png`)**
   - *Issue:* While honest (zero fabricated food photography!), repeating the literal text `"No photo in dataset"` on every single card header looks like an internal developer placeholder rather than a polished consumer dining experience. The monospace IDs (`R001`, `D0001`) also compete visually with dish/restaurant titles.
   - *Fix:* Keep **one** honest note in the discovery page subheading (`"Honest dataset — no stock photos used for listings"`) and turn `CatalogFallbackThumb` into a clean, minimal typographic cuisine strip (cuisine monogram + cuisine label + subtle dotted pattern, no repeated `"No photo in dataset"`). Tone down `R001`/`D0001` opacity/size or place subtly in footer metadata.

5. **Hidden rotated blush editorial frame behind hero photo (`step_10_shot_1.png`)**
   - *Where:* `WelcomeHero.tsx` (`<div className="... -z-10 rotate-2 ...">`).
   - *Issue:* Because its parent `<figure>` lacks `isolate` (or is under an opaque root background), `-z-10` drops behind the canvas background — making the hero photo render completely straight instead of gently framed against the blush accent card.
   - *Fix:* Add `isolate` to the `<figure>` wrapper so the subtle rotated blush editorial offset frame actually renders as designed!

6. **Unequal card heights in Homepage Discovery Preview (`step_14_shot_1.png`)**
   - *Issue:* The left `"Regional kitchens"` card photo area is taller than the right `"Transparent dish metadata"` card, creating an awkward misaligned bottom edge (left looks weighted down while right leaves extra vertical padding).
   - *Fix:* Enforce matching card image heights (`h-[240px]` or identical aspect ratio + `flex h-full flex-col`) so both bottom baselines align cleanly.

7. **Mobile `"3,000 LIVE DISHES"` badge stretches full-width (`step_20_shot_2.png`)**
   - *Issue:* On `390×844`, the Saffron pill stretches across the entire container width like a banner bar instead of hugging its label.
   - *Fix:* Apply `w-fit self-start` to the badge.

8. **AI Assistant unauthenticated vertical crowding (`step_36_shot_1.png`, `step_38_shot_1.png`)**
   - *Issue:* Stacking the `GEMINI READY (GEMINI-3.5-FLASH-LITE)` badge + sign-in gate card + 2 MCP safety cards + full empty chat card + 4 disabled prompt buttons + disabled composer makes the page unnecessarily long before the user signs in. The raw model badge (`GEMINI-3.5-FLASH-LITE`) also reads developer-facing rather than polished consumer copy.
   - *Fix:* Soften the status pill label (e.g., `"AI ready"` with model name in tooltip/muted note) and make the disabled composer visually compact when signed out.

### Minor / Low Priority

9. **Compact filter `<select>` caret spacing on `/restaurants` (`step_26_shot_1.png`):** Vertical text centering at `40px` is now clean, though the native browser caret (`▼`) sits slightly tight against the rounded-full right border compared to the upper-row selects. Adding `pr-7` or using standard rounded-full custom SVG chevron improves visual polish.
10. **Sparse unauth empty states on `/checkout` (`step_40_shot_1.png`) and `/orders` (`step_42_shot_1.png`):** Visually cohesive and properly headed (`<h1>`), though adding a subtle inline summary pill or secondary link (e.g., `"How Proof Before Place works →"` on `/checkout`) gives visitors better context without pretending an order exists.
11. **Signup mobile password strength bar (`step_46_shot_1.png`, `step_51_shot_1.png`):** Looks super clean and accessible; optionally showing subtle muted hint segments before typing makes the security affordance discoverable earlier.

---

## 4. What Already Works Exceptionally Well

- **Hero & Discovery Food Photography (`step_10_shot_1.png`, `step_14_shot_1.png`, `step_20_shot_1.png`):** Cohesive, warm natural daylight linen/ceramic photography that looks art-directed rather than generic stock.
- **Colour Discipline & Warmth:** Vanilla Cream canvas, Warm White cards, Roasted Cocoa ink/footer, Tomato Coral CTAs, and Saffron Gold highlights feel cohesive on every single route. Green is strictly disciplined to deterministic `PASS` / `OPEN` statuses.
- **Trust Communication (`step_14_shot_2.png`, `step_30_shot_1.png`, `step_30_shot_2.png`):** The `#trust` Order Assurance Concept card and the live `/restaurants/R001` missing-allergen banner (`"18 of 25 shown dishes have missing allergen metadata"`) make Zuvi's differentiator unmistakable and honest.
- **Mobile Auth Forms (`step_44_shot_1.png`, `step_46_shot_1.png`, `step_51_shot_1.png`):** `/login` fits completely above the fold on `390×844` with crisp touch targets, clean spacing, and accessible password toggles.
- **Responsive Zero-Overflow Discipline:** Confirmed clean stacking and generous spacing across `1440×900` and `390×844` on all captured routes.

---

## 5. Recommended Next Action (Awaiting Approval)

No files have been modified during Phase 6.9.1.1. Upon approval, a small, low-risk **Phase 6.9.1.2 Polish Pass** (touching only `AssistantIntroSection.tsx`, `Sidebar.tsx`, `WelcomeHero.tsx`, `DiscoveryPreview.tsx`, `CatalogFallbackThumb.tsx`, `RestaurantDiscoveryClient.tsx`, and `AssistantView.tsx`) would resolve all 3 High-priority defects and Medium items #4–#8, bringing every public page cleanly into the **9+/10** range.
