# Phase 6.9.1 — Zuvi Premium Visual Redesign Report

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent  
**Tagline:** Think. Check. Order.  
**Creative Direction:** Warm Gastronomic Modernism  
**Scope:** Complete visual, responsive, and accessibility redesign across all 12 existing Next.js App Router customer pages in `apps/genie-web/`.  
**Backend/DB/MCP/Security Impact:** None — zero modifications to Commerce API business logic, Neon PostgreSQL schema/records, MCP tool contracts, OAE/OAP validation rules, authentication/CSRF controls, or `.env` files. No Git operations were executed.

---

## 1. Design System & Colour Tokens

Defined in [globals.css](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/apps/genie-web/src/app/globals.css) using CSS custom properties and Tailwind v4 `@theme inline`.

| Role | Token | Hex | Usage |
| --- | --- | --- | --- |
| Primary Canvas | `--bg-ivory` | `#FFF5E9` | Vanilla Cream global background |
| Supporting Surface | `--bg-surface` / `--bg-surface-deep` | `#F5E3DA` / `#EBD2C5` | Soft Blush filter panels, chips, skeletons |
| Elevated Surface | `--bg-card` | `#FFFCF8` | Warm White cards, modals, inputs |
| Signature Accent | `--brand-coral` | `#E85D3F` | Tomato Coral brand marks, icons, highlights |
| Accessible Coral Fill/Text | `--brand-coral-deep` / `--brand-coral-hover` | `#C44024` / `#A9351C` | WCAG AA+ primary CTA fills, active states, focus rings |
| Deep Brand / Primary Ink | `--brand-cocoa` / `--ink-primary` | `#542C25` | Roasted Cocoa headings, hero CTA, assistant band, footer |
| Secondary / Muted Ink | `--ink-secondary` / `--ink-muted` | `#6B473E` / `#7D5E55` | Warm cocoa text hierarchy |
| Highlight Accent | `--accent-saffron` / `--accent-saffron-ink` | `#F2B84B` / `#7D4D05` | Saffron Gold ratings, sparks, warning banners, Ledger badges |
| Verification PASS | `--status-pass` / `--status-pass-bg` | `#1F5F42` / `#E8F3EC` | Reserved strictly for deterministic `PASS` outcomes |
| Verification UNCERTAIN | `--status-uncertain` / `--status-uncertain-bg` | `#7D4D05` / `#FEF3D4` | Saffron family for missing metadata / high-value notices |
| Verification BLOCK | `--status-block` / `--status-block-bg` | `#9E2A22` / `#FDECE9` | Blocked/cancelled deterministic statuses |

Legacy semantic aliases (`--brand-forest`, `--brand-sage`, `--accent-terracotta`) are mapped cleanly to the new palette so zero stale forest-green styling remains. Added `.passport-pattern` dotted architectural texture reserved for Passport evidence headers and cuisine fallback headers.

**Typography:** Preserved `Fraunces` (`--font-display`) for expressive editorial headings and `DM Sans` (`--font-sans`) for crisp readable UI copy and tabular numbers.  
**Shape & Elevation:** Pill-shaped primary/secondary buttons and filter chips (`rounded-full`), cocoa-tinted soft elevation shadows (`--shadow-soft`, `--shadow-card`, `--shadow-coral`), and accessible `2px` Tomato Coral `:focus-visible` outlines.

---

## 2. Modified Files by Area

All changes were strictly confined to `apps/genie-web/src/`:

1. **Design Tokens & Shared Primitives (Stage 1)**
   - `app/globals.css` — full Warm Gastronomic Modernism palette, shadows, `.passport-pattern`, coral focus ring
   - `components/brand/ZuviLogo.tsx` — Tomato Coral bowl + Saffron Gold spark + Roasted Cocoa wordmark
   - `components/ui/Button.tsx` — pill buttons, `primary` (`#C44024`), `cocoa` variant, `next/link`-backed `ButtonLink`, `min-h-[44px]`/`48px` sizes
   - `components/ui/Badge.tsx` — pill badges adding `coral` and `saffron` variants
   - `components/ui/Surface.tsx` — added `cocoa` and `coral` surface tones
   - `components/ui/States.tsx` — `EmptyState` defaults to `headingLevel="h1"` (fixes missing `<h1>` on all 6 unauth protected routes)
   - `components/ui/FormField.tsx` — `min-h-[44px]` inputs with coral focus ring
   - `components/ui/ConfirmDialog.tsx` — Warm White dialog, `2px` border, `40×40` close target, `accent-coral-deep` checkbox
   - `components/layout/Navbar.tsx` — switched inline-nav/hamburger breakpoint from `md:` to `lg:` (`1024px`) fixing tablet `768×1024` overflow; `h-[72px]`, `whitespace-nowrap`, `44×44` mobile/tablet targets
   - `components/layout/Footer.tsx` — Roasted Cocoa `#542C25` editorial footer with Saffron Gold headings and proof pill
   - `components/layout/Sidebar.tsx` — coral-accented section index and `Safety Guarantee` callout
2. **Homepage, Login & Signup (Stage 2)**
   - `components/dashboard/WelcomeHero.tsx` — editorial hero, pill search bar (`"South Indian, dosa, Bengaluru…"`), `Ask Zuvi AI` cocoa CTA, blush editorial photo frame, OAE Passport callout
   - `components/dashboard/DiscoveryPreview.tsx` — updated stale `"once live browsing connects"` copy, asymmetric 2-col imagery, `<ButtonLink>` CTA strip
   - `components/dashboard/AssistantIntroSection.tsx` — full-width Roasted Cocoa `#542C25` band with Saffron Gold accents & coral CTA
   - `components/trust/AssuranceConceptSection.tsx` — sample Order Assurance Passport card with `.passport-pattern` header and PASS/UNCERTAIN/BLOCK icons + labels
   - `components/auth/LoginForm.tsx` — added accessible password visibility toggle (`Eye`/`EyeOff`, `aria-pressed`)
   - `components/auth/SignupForm.tsx` — added password visibility toggle + live 4-segment password strength indicator + pill allergen chips
   - `app/login/page.tsx`, `app/signup/page.tsx` — editorial blush/saffron food photo frames
3. **Restaurant Discovery & Menu (Stage 3)**
   - `components/catalog/CatalogFallbackThumb.tsx` — dotted warm typographic fallback headers (zero fake photos)
   - `components/catalog/DishCard.tsx` — saffron rating pill, coral flame spice level, veg/egg/non-veg indicator, missing-allergen warning banner, `min-h-[44px]` `Add` and `Details` buttons
   - `components/catalog/RestaurantDiscoveryClient.tsx` — pill `Restaurants`/`Dishes` segmented switcher, vertically centered `40px` filter pill `<select>` controls, hover-elevated cards
   - `components/catalog/RestaurantDetailClient.tsx` — restaurant banner, saffron rating pill, prominent missing-allergen notice, Warm White `Escape`-accessible dish detail modal
4. **AI Assistant Studio (Stage 4)**
   - `components/assistant/AssistantView.tsx` — cocoa user bubbles (`text-card`), coral-soft bot avatar, safety boundary cards, `44px+` prompt chips, coral-focus composer
   - `components/assistant/AssistantResultCards.tsx` — warm gastronomic restaurant/menu/cart/OAP/tracking/approval-gate cards
   - `components/assistant/AssistantMarkdown.tsx` — safe zero-HTML React renderer with coral-soft inline code pills
5. **Account & Persistent Constraint Ledger (Stage 5)**
   - `components/account/AccountDashboard.tsx`, `ProfileForm.tsx`, `AddressManager.tsx`, `ConstraintLedgerView.tsx` — coral eyebrow pills, `ButtonLink` CTAs, saffron `Ledger vN` badge, pill allergen/city chips, `accent-coral-deep` checkboxes
6. **Smart Cart, Checkout & Order Assurance Passport (Stage 6)**
   - `components/trust/OrderAssurancePassportCard.tsx` — flagship verification document with `.passport-pattern` header, `2px` border, accessible PASS/UNCERTAIN/BLOCK band, `32×32` hash copy button, saffron `Safety critical` tags
   - `components/cart/CartView.tsx` — `40×40` rounded qty stepper & remove button, Roasted Cocoa subtotal summary card with coral checkout CTA
   - `components/checkout/CheckoutView.tsx` — `ButtonLink` actions, clear confirmation checkbox, high-contrast Saffron `> ₹2,000` extra-confirmation panel
7. **My Orders, Details & Simulated Tracking (Stage 7)**
   - `components/orders/OrderStatusBadge.tsx` — `saffron` (`ACCEPTED`), `coral` (`OUT_FOR_DELIVERY`), `uncertain` (`PREPARING`), `pass` (`DELIVERED`), `block` (`CANCELLED`)
   - `components/orders/OrderTimeline.tsx` — Tomato Coral active stage circle with coral ring halo, green completed line/checks
   - `components/orders/OrdersListView.tsx` — pill status filters (active Roasted Cocoa), `ButtonLink` row actions
   - `components/orders/OrderDetailView.tsx` — saffron non-GPS simulated tracking disclosure banner, clean snapshot summary

**Codebase hygiene sweep:** `0` remaining hardcoded `#fbf8f3` values, `0` `"once live browsing"` strings, `0` `"Live data pending"` / `"FOUNDATION BUILD"` strings, and `0` `dangerouslySetInnerHTML` usages in `apps/genie-web/src`.

---

## 3. All 12 Routes Covered

1. `/` (Homepage / Editorial Dashboard)
2. `/restaurants` (Live Neon Discovery — Restaurants & Dishes)
3. `/restaurants/[id]` (Restaurant Details, Menu & Dish Modal)
4. `/assistant` (Ask Zuvi AI Assistant Studio)
5. `/login` (Sign In + Password Visibility Toggle)
6. `/signup` (Sign Up + Password Toggle + 4-Segment Strength Indicator)
7. `/account` (Profile & Saved Addresses)
8. `/preferences` (Persistent Constraint Ledger)
9. `/cart` (Smart Cart)
10. `/checkout` (Order Preview & Order Assurance Passport)
11. `/orders` (Order History & Status Filters)
12. `/orders/[orderId]` (Order Details, Simulated Timeline & Cancellation)

*(No standalone `/dishes/[id]` route exists; dish inspection remains inline via modal on `/restaurants/[id]`.)*

---

## 4. Verification Results

### Typechecks, Builds, Tests & Secret Scan
- **Typechecks (`5/5` passed, exit `0`):** `@zuvi/database`, `@zuvi/order-assurance`, `@zuvi/commerce-api`, `@zuvi/mcp-server`, `@zuvi/genie-web`.
- **Production builds (`5/5` passed, exit `0`):** `@zuvi/database`, `@zuvi/order-assurance`, `@zuvi/commerce-api`, `@zuvi/mcp-server`, `@zuvi/genie-web` (all 32 static/dynamic routes + middleware compiled cleanly).
- **Automated unit & engine tests (`157/157` passed across 16 suites):**
  - `commerce-api-client.test.ts`: `21/21`
  - `discovery-tools.test.ts`: `8/8`
  - `cart-tools.test.ts`: `9/9`
  - `order-tools.test.ts`: `11/11`
  - `tracking-tools.test.ts`: `13/13`
  - `commerce-bff-security.test.ts`: `11/11`
  - `mcp-port-config.test.ts`: `6/6`
  - `mcp-server-client-integration.test.ts`: `5/5`
  - `phase63-auth-schemas.test.ts`: `7/7`
  - `phase64-catalog-schemas.test.ts`: `4/4`
  - `phase65-commerce-schemas.test.ts`: `5/5`
  - `phase66-orders-schemas.test.ts`: `4/4`
  - `phase67-assistant-security.test.ts`: `10/10`
  - `phase681-p0-security.test.ts`: `9/9`
  - `@zuvi/order-assurance` `validators.test.ts`: `26/26`
  - `@zuvi/order-assurance` `engine.test.ts`: `8/8`
- **Client-bundle secret scan (`apps/genie-web/.next/static`, `74` files):** `0` real secret values or credential patterns leaked (`GEMINI_API_KEY` appears solely inside the UI status label `"GEMINI_API_KEY not set"`).
- **`git diff --check`:** exit `0` (zero whitespace errors).

### Live Browser Verification (`http://localhost:3000`, read-only)
All three servers (`commerce-api` `:4000`, `mcp-server` `:4100`, `genie-web` `:3000` with `COMMERCE_API_URL` and `MCP_SERVER_URL`) ran live against Neon PostgreSQL. Zero failed network requests and zero console errors were observed.

| Route | Viewport | Result | Measured Max Right vs Width |
| --- | --- | --- | --- |
| `/` | `1440×900` | PASS | header `1256.33`, section `1424.67` |
| `/` | `1366×768` | PASS | header `1219.33`, section `1350.67` |
| `/` | **`768×1024`** | **PASS (fixed)** | hamburger visible (`x=676.7..720.7`), header `720.67`, section `752.67` |
| `/` | `390×844` | PASS | header `354.67`, section `374.67` (drawer open/close verified) |
| `/` | `360×800` | PASS | header `324.67`, section `344.67` |
| `/restaurants` | `1440×900` / `390×844` | PASS | main `948` / `374.67` (`120` live restaurants, `3,000` dishes) |
| `/restaurants/R001` | `1440×900` | PASS | main `948` (`Chaat Hub 1`, `25` dishes, modal open + `Escape` close verified) |
| `/assistant` | `1440×900` / `390×844` | PASS | main `1424.67` / `374.67` (`GEMINI READY (GEMINI-3.5-FLASH-LITE)`) |
| 6 unauth protected routes | `1440×900` | PASS | main `1288.33` |

**Unauthenticated Protected Route `<h1>` Verification (`6/6` fixed):**
- `/account` → `"Sign in to view your account"`
- `/preferences` → `"Sign in to manage your Constraint Ledger"`
- `/cart` → `"Sign in to view your Smart Cart"`
- `/checkout` → `"Sign in to preview your order"`
- `/orders` → `"Sign in to view your orders"`
- `/orders/00000000-0000-0000-0000-000000000000` → `"Sign in to view this order"`

**Auth UX Verification:**
- `/login`: `Show password` ↔ `Hide password` toggled input `type` (`password` → `text` → `password`).
- `/signup`: password toggle verified; `"abc"` → `"Minimum 8 characters required"`, `"Zuvi!2026Safe"` → `"Strong password"` (form not submitted).

**Host-Verified Screenshot:**
- [final_step_32.png](file:///C:/Users/Maya%20P/.gemini/antigravity/brain/34b650fc-932f-49d4-b316-80982824c040/browser_evidence/800b2f8a-bf51-4ffb-a75b-937b0d63c18f/final_step_32.png) — `/cart` unauth gate (`1440×900`) showing crisp Vanilla Cream canvas, Warm White card, Tomato Coral CTA, and Roasted Cocoa editorial footer.

**Verifier-Captured Local Screenshots** *(saved under the browser subagent sandbox during this session)*:
- `/` (`1440×900`, `768×1024`, `390×844` drawer, assistant/footer), `/restaurants` (`1440×900`), `/restaurants/R001` & dish modal (`1440×900`), `/login` (`1440×900`), `/assistant` (`1440×900`).

---

## 5. Post-Audit Tweaks & Honest Limitations

1. **Two tiny polish fixes applied after the browser pass** (and verified via clean `@zuvi/genie-web` typecheck + production rebuild; **not re-captured in a second browser pass**):
   - Shortened hero search placeholder in `WelcomeHero.tsx` from `"South Indian, Jain-friendly, Bengaluru…"` to `"South Indian, dosa, Bengaluru…"` to prevent truncation before `Explore menus`.
   - Set explicit `h-[40px] py-0 leading-[40px]` on the 4 compact rounded-full `<select>` filter pills in `RestaurantDiscoveryClient.tsx` for better vertical text centering.
2. **Authenticated views (`/account`, `/preferences`, `/cart` populated, `/checkout` live OAP, `/orders`, `/orders/[orderId]`):** Because live verification was strictly read-only with zero Neon account creation or orders, authenticated component states were verified via TypeScript strict checks, production compilation, and schema/unit tests — not signed-in browser screenshots.
3. **Hero/editorial JPEGs:** Existing generated food photos (`public/images/*.jpg`) were preserved unchanged (~2.23 MB total) to avoid altering approved photography or installing image-processing packages.
4. **Git state:** All Phase 6.9.1 edits (alongside the prior pending Phase 6.8.5.4 release manifest files) remain uncommitted in the working tree awaiting user approval.
5. **Background processes:** All three temporary local servers (`commerce-api`, `mcp-server`, `genie-web`) were stopped cleanly after verification.
