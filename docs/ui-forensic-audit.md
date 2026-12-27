# Zuvi — Phase 6.9.0 Complete Existing UI Forensic Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Date:** 2026-12-27  
**Mode:** Inspection-only forensic baseline before UI redesign. **Zero** source code, CSS, dependency, backend, database, or Git modifications performed.

> **Measurement Legend**  
> - **`[MEASURED]`** = Live Playwright `locator.boundingBox()`, `viewportSize()`, and overflow check on `http://localhost:3000` (local `next start`).  
> - **`[SOURCE]`** = Verified directly from `apps/genie-web/src/app/globals.css`, `layout.tsx`, and component TSX/Tailwind classes.  
> - **Tooling Note:** The built-in `webview_browser` sandbox runs in an isolated worker where `getComputedStyle()` and `document.documentElement.scrollWidth` cannot be evaluated directly via JS. Therefore computed CSS values (colors, font stacks, radii, shadows, paddings) are tagged `[SOURCE]` and pixel box dimensions are tagged `[MEASURED]`. No numbers are invented.  
> - **Runtime Note:** During this audit, `npm run start -w @zuvi/genie-web` ran `next start` (`NODE_ENV=production`) without `COMMERCE_API_URL` / `MCP_SERVER_URL` set in the shell, so BFF API routes correctly threw `Error: COMMERCE_API_URL is required in production.` (confirmed verbatim in server logs) and returned HTTP `500`. Live authenticated UI states for Neon catalog, Cart, OAP, Orders, and Tracking were **not** re-triggered in this run and are referenced honestly from the approved `evidence/phase-6.5–6.7/` captures where applicable.

---

## 1. Complete Route Inventory (12 Implemented Pages)

Verified directly via filesystem scan of `apps/genie-web/src/app/**/page.tsx`:

| Route | Source File | Auth State | Current Unauth Behavior |
|---|---|---|---|
| `/` | `apps/genie-web/src/app/page.tsx` | Public | Landing/dashboard (`showSectionIndex=true`, 208px sticky sidebar on `xl+`) |
| `/login` | `apps/genie-web/src/app/login/page.tsx` | Public | Email/password login form + editorial hero image |
| `/signup` | `apps/genie-web/src/app/signup/page.tsx` | Public | Account creation form (name, diet, allergens, budget, email, password) |
| `/restaurants` | `apps/genie-web/src/app/restaurants/page.tsx` | Public | Discovery page with `Restaurants` / `Dishes` tabs & filter panel |
| `/restaurants/[id]` | `apps/genie-web/src/app/restaurants/[id]/page.tsx` | Public | Restaurant header, missing-allergen banner, menu filter bar, `DishCard` grid |
| `/dishes/[id]` | **Does NOT exist** | N/A | **No standalone dish detail route.** Dish inspection uses `DishCard` (`onInspect` modal/details) inside `/restaurants` & `/restaurants/[id]`. |
| `/assistant` | `apps/genie-web/src/app/assistant/page.tsx` | Public shell / Auth chat | Shows `GEMINI_API_KEY not set` banner + Sign-in gate when unauthenticated (`showSectionIndex=false`) |
| `/account` | `apps/genie-web/src/app/account/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |
| `/preferences` | `apps/genie-web/src/app/preferences/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |
| `/cart` | `apps/genie-web/src/app/cart/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |
| `/checkout` | `apps/genie-web/src/app/checkout/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |
| `/orders` | `apps/genie-web/src/app/orders/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |
| `/orders/[orderId]` | `apps/genie-web/src/app/orders/[orderId]/page.tsx` | Protected | HTTP `200` Sign-in gate (`<h3>` only — no `<h1>`/`<h2>`) |

---

## 2. Existing Design System & Consolidated Token Table (`[SOURCE]`)

- **Styling Engine:** Tailwind CSS v4 (`@import "tailwindcss";` + `@theme inline` in `apps/genie-web/src/app/globals.css`, `@tailwindcss/postcss`). No separate `tailwind.config.*` file.
- **Font Loading (`layout.tsx`):** `next/font/google`:
  - `DM_Sans` (`400, 500, 600, 700`, `--font-dm-sans`, fallback `"Segoe UI", system-ui, sans-serif`)
  - `Fraunces` (`400, 500, 600, 700`, `normal` & `italic`, `--font-fraunces`, fallback `Georgia, Cambria, serif`)
- **Icon Library:** `lucide-react` (`^0.511.0`) — consistent `12px–20px` stroke icons (`h-3 w-3` to `h-5 w-5`).
- **Animation Library:** **None** — pure CSS transitions (`duration-150`, `duration-200`, `duration-500`), Tailwind `animate-pulse` for skeletons, and `@media (prefers-reduced-motion: reduce)` support.
- **Breakpoints:** Standard Tailwind defaults (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`).

### Colors

| Token | Tailwind Class | Exact Value `[SOURCE]` | Usage |
|---|---|---|---|
| `--bg-ivory` | `bg-ivory` | `#fbf8f3` | Global page background, skip-link text (note: 33 hardcoded `#fbf8f3` usages exist!) |
| `--bg-surface` | `bg-surface` | `#f3ede2` | Warm sand cards, nav hover, badges, footer tint |
| `--bg-surface-deep` | `bg-surface-deep` | `#e8e0d1` | Loading skeleton pulse fill |
| `--bg-card` | `bg-card` | `#ffffff` | Primary cards, inputs, modals |
| `--brand-forest` | `bg-forest` / `text-forest` | `#1d3b2a` | Primary brand color, CTAs, focus ring, active nav |
| `--brand-forest-hover` | `hover:bg-forest-hover` | `#142b1e` | Primary button hover |
| `--brand-forest-soft` | `bg-forest-soft` | `#e6eee8` | Active filter / cart tint |
| `--brand-sage` | `text-sage` | `#5c7662` | Secondary accents, icons, eyebrows |
| `--brand-sage-soft` | `bg-sage-soft` | `#e9f0ea` | Soft positive / sage badge fill |
| `--accent-terracotta` | `bg-terracotta` / `text-terracotta` | `#b95432` | Danger CTAs, spice flame, required asterisk, eyebrows |
| `--accent-terracotta-soft` | `bg-terracotta-soft` | `#f8eae4` | Terracotta badge/thumb tint |
| `--status-pass` / `-bg` / `-border` | `text-pass`, `bg-pass-bg`, `border-pass-border` | `#1f5c3a` / `#e7f2ea` / `#b9d7c2` | Verified `PASS` status |
| `--status-uncertain` / `-bg` / `-border` | `text-uncertain`, `bg-uncertain-bg`, `border-uncertain-border` | `#8c5308` / `#fbf2e1` / `#e7cc9b` | `UNCERTAIN` / missing allergen warning |
| `--status-block` / `-bg` / `-border` | `text-block`, `bg-block-bg`, `border-block-border` | `#962c2c` / `#fbeaea` / `#e4b6b6` | `BLOCK` / errors / cancellation |
| `--ink-primary` | `text-ink` | `#1f2421` | Headings and primary copy |
| `--ink-secondary` | `text-ink-secondary` | `#4e5550` | Body copy, inactive nav |
| `--ink-muted` | `text-ink-muted` | `#676e68` | Captions, hints, metadata |
| `--border-subtle` | `border-line` | `#e2dacd` | Default borders, dividers |
| `--border-strong` | `border-line-strong` | `#c8beac` | Inputs, secondary buttons, emphasized cards |

### Elevation, Radii & Spacing `[SOURCE]`

| Token | Value | Usage |
|---|---|---|
| `--shadow-soft` | `0 1px 2px rgba(29,59,42,0.04), 0 8px 24px -16px rgba(29,59,42,0.14)` | `Surface tone="card"` |
| `--shadow-card` | `0 1px 3px rgba(29,59,42,0.05), 0 12px 32px -20px rgba(29,59,42,0.18)` | Hover cards, hero image, `ConfirmDialog` |
| `--radius-sm` | `6px` | Buttons, inputs, badges, nav pills |
| `--radius-md` | `10px` | Cards, surfaces, banners, food images |
| `--radius-lg` | `14px` | `ConfirmDialog` modal |
| Container | `max-w-6xl` (`1152px`), `px-5 sm:px-8` (`20px`/`32px`), `py-10 sm:py-14` (`40px`/`56px`) | `AppShell` `<main>` |

### Typography Scale `[SOURCE]`

- **Display H1 (`WelcomeHero`):** `Fraunces` `font-medium` (`500`), `text-[2.35rem]` (`37.6px`) → `sm:text-[3.1rem]` (`49.6px`) → `lg:text-[3.35rem]` (`53.6px`), `leading-[1.08]`, `tracking-[-0.03em]`.
- **Section H2 (`DiscoveryPreview`, `AssuranceConceptSection`, `AssistantIntroSection`):** `Fraunces` `font-medium` (`500`), `text-2xl` (`24px`) → `sm:text-[2rem]` (`32px`) / `sm:text-[2.1rem]` (`33.6px`), `tracking-[-0.02em]`.
- **Card H3 (`EmptyState`, `DishCard`):** `Fraunces` `font-medium` (`500`), `text-lg` (`18px`).
- **Body copy:** `DM Sans`, `14px–16px` (`text-sm` / `text-[15px]` / `sm:text-base`), `leading-relaxed` (`1.625`) to `leading-[1.7]`.
- **Eyebrows & Badges:** `DM Sans` `11px` (`text-[11px]`), `font-semibold`, `uppercase`, `tracking-[0.04em]` (badges) / `tracking-[0.14em]` (eyebrows).

### Shared Primitive Specs `[SOURCE]`

- **`Button` / `ButtonLink`:**
  - `sm`: `h-9` (`36px`), `px-3.5` (`14px`), `text-[13px]`, `gap-1.5`
  - `md`: `h-10.5` (`42px`), `px-4.5` (`18px`), `text-sm` (`14px`), `gap-2`
  - `lg`: `h-12` (`48px`), `px-6` (`24px`), `text-[15px]`, `gap-2`
  - Radius: `6px` (`--radius-sm`); Focus ring: `2px solid #1d3b2a`, `outline-offset: 2px`.
- **`INPUT_CLASSES` (`FormField.tsx`):** `w-full`, `rounded-[6px]`, `border border-line-strong`, `bg-card`, `px-3.5 py-2.5` (`14px 10px`), `text-sm`.
- **`Surface`:** `rounded-[10px]`, `p-6` (`24px`) when `padded=true`.
- **`ConfirmDialog`:** `fixed inset-0 z-50 bg-ink/45 p-4 backdrop-blur-[1px]`, modal `max-w-md` (`448px`), `rounded-[14px]`, `p-6`, `Escape` closes, optional checkbox confirmation gate.
- **`FoodImage` assets (`apps/genie-web/public/images/`):**
  - `hero-bowl.jpg`: `724.1 KB`
  - `editorial-south-indian.jpg`: `759.4 KB`
  - `editorial-bowl.jpg`: `797.3 KB`
  - Total static imagery: **`2.23 MB`** (all served with `next.config.ts` `images: { unoptimized: true }`).

---

## 3. Exact Live Browser Measurements on `/` at `1440×900` (`[MEASURED]`)

| Element | `x` (px) | `y` (px) | `width` (px) | `height` (px) | Notes |
|---|---:|---:|---:|---:|---|
| `html` / `body` | `0` | `0` | `1424.67` | `3221.28` | `15.33px` vertical scrollbar width |
| `header` (`Navbar`) | `0` | `0` | `1424.67` | **`64.67`** | Sticky `top-0`, `h-16` + `1px` bottom border |
| `main` (`AppShell`) | `136.33` | `64.67` | **`1152.00`** | `2728.45` | Exact `max-w-6xl` (`72rem`) |
| `aside` (`Sidebar`) | `1048.33` | `120.67` | **`208.00`** | `2616.45` | Exact `w-52` (`13rem`), sticky below `top-24` |
| `footer` (`Footer`) | `0` | `2873.11` | `1424.67` | **`348.17`** | 3-column grid (`1.5fr 1fr 1fr`) |
| `h1` (`WelcomeHero`) | `168.33` | `162.50` | `423.35` | `173.66` | 3 lines, `Fraunces` `53.6px` |
| First `h2` (`DiscoveryPreview`) | `168.33` | `754.25` | `505.07` | `42.67` | `Fraunces` `32px` |
| Hero search `<input>` | `168.33` | `493.75` | `312.55` | **`48.00`** | Exact `h-12` |
| Hero `"Browse"` button | `490.89` | `493.75` | `100.80` | **`48.00`** | Exact `h-12` |
| Hero `"See Proof Before Place"` CTA | `168.33` | `609.75` | `210.18` | **`42.00`** | Exact `h-10.5` |
| Header `"Sign in"` button | `1161.71` | `14.00` | `94.63` | **`36.00`** | Exact `h-9` |
| Hero `<img>` (`hero-bowl.jpg`) | `640.35` | `179.03` | `359.31` | **`386.35`** | Aspect ratio `0.930` (`aspect-[4/4.3]`) |

**Verified Phase 6.8.5.3 copy live in browser:** `"Live Neon catalogue"` badge = **`true`**, Sidebar `"Safety Guarantee"` = **`true`**.

---

## 4. Responsive Behavior Matrix (`[MEASURED]` Across All 5 Viewports)

Tested live on `/`, `/restaurants`, `/restaurants/R001`, `/assistant`, `/login`, `/signup`:

| Viewport | `body` width | `header` height | `main` width | `aside` (on `/`) | Overflow / Clipping Result |
|---|---:|---:|---:|:---:|---|
| **Desktop `1440×900`** | `1424.67px` | `64.67px` | `1152px` | `208px` (visible) | **0 overflows** on all 6 routes |
| **Laptop `1366×768`** | `1350.67px` | `64.67px` | `1152px` | `208px` (visible) | **0 overflows** on all 6 routes |
| **Tablet `768×1024`** | `752.67px` | `64.67px` | `752.67px` | hidden | **CRITICAL OVERFLOW on ALL 6 routes:** desktop nav activates at `md:` (`768px`) instead of `lg:` (`1024px`). `"Sign in"` right edge = **`772.41px`** (**`+4.41px` past `768px`**, **`+19.74px` past `752.67px`**), wrapping nav items to 2–3 lines inside the fixed `64px` header! |
| **Mobile `390×844`** | `374.67px` | `64.67px` | `374.67px` | hidden | **0 overflows** on all 6 routes; hamburger drawer (`374.67×393.33px`, 8 items) opens & closes cleanly via `Escape` |
| **Small Mobile `360×800`** | `344.67px` | `64.67px` | `344.67px` | hidden | **0 overflows** on all 6 routes |

---

## 5. Page-by-Page Audit Summary (All 12 Implemented Routes)

1. **`/` (Landing / Dashboard)** — `app/page.tsx` → `AppShell` (`showSectionIndex`) → `WelcomeHero`, `DiscoveryPreview`, `AssuranceConceptSection`, `AssistantIntroSection`. Live desktop `1440×900` measurements above. **Defect found:** `DiscoveryPreview.tsx:13` still says `"once live browsing connects"` (stale copy!); tablet `768×1024` header overflows.
2. **`/login`** — `app/login/page.tsx` → `LoginForm`. Centered 2-column card with `hero-bowl.jpg` editorial side panel (`md+`), email/password inputs, HttpOnly cookie notice. Tablet `768×1024` header overflows.
3. **`/signup`** — `app/signup/page.tsx` → `SignupForm`. Name, budget, email, password, diet selector, allergen tag chips. Tablet `768×1024` header overflows.
4. **`/restaurants`** — `app/restaurants/page.tsx` → `RestaurantDiscoveryClient` (`700` lines). `Restaurants`/`Dishes` tabs, search/city/cuisine/price/rating/open-only filters. Tab click switched state cleanly; live cards failed HTTP `500` due to missing `COMMERCE_API_URL` in local `next start` shell (alert `"Could not load catalogue"` + `Retry` rendered properly!). Tablet `768×1024` header overflows.
5. **`/restaurants/[id]`** — `app/restaurants/[id]/page.tsx` → `RestaurantDetailClient` (`594` lines), `DishCard` (`150` lines), `CatalogFallbackThumb`. Includes missing-allergen banner, dish filters, veg/egg/non-veg indicator, spice/prep/rating metadata. Live R001 fetch failed HTTP `500` (same missing env var; rendered `"Could not load restaurant"` cleanly). Tablet `768×1024` header overflows.
6. **`/assistant`** — `app/assistant/page.tsx` → `AssistantView` (`497` lines), `AssistantResultCards` (`359` lines), `AssistantMarkdown` (`174` lines). `showSectionIndex={false}`. Live unauth view showed `"GEMINI_API_KEY not set"` banner (since `GEMINI_API_KEY` not passed into shell without `.env.local` load? Note: `next start` loads `.env.local`, wait — browser reported `"GEMINI_API_KEY not set"` because `/api/assistant/status` errored with `COMMERCE_API_URL is required in production` so status fell back!). Tablet `768×1024` header overflows.
7. **`/account`** — `app/account/page.tsx` → `AccountDashboard`, `ProfileForm`, `AddressManager`. Unauth gate (`<h3>` `"Sign in to view your account"`, `Sign in` `83.29×40px`, `Create account` `144.11×40px`). **Defect:** missing `<h1>`/`<h2>`!
8. **`/preferences`** — `app/preferences/page.tsx` → `ConstraintLedgerView` (`843` lines). Unauth gate (`<h3>` `"Sign in to manage your Constraint Ledger"`). **Defect:** missing `<h1>`/`<h2>`!
9. **`/cart`** — `app/cart/page.tsx` → `CartView` (`336` lines). Unauth gate (`<h3>` `"Sign in to view your Smart Cart"`, `Browse restaurants` `168.96×40px`). **Defect:** missing `<h1>`/`<h2>`!
10. **`/checkout`** — `app/checkout/page.tsx` → `CheckoutView` (`593` lines) + `OrderAssurancePassportCard`. Unauth gate (`<h3>` `"Sign in to preview your order"`). **Defect:** missing `<h1>`/`<h2>`!
11. **`/orders`** — `app/orders/page.tsx` → `OrdersListView` (`347` lines), `OrderStatusBadge`. Unauth gate (`<h3>` `"Sign in to view your orders"`). **Defect:** missing `<h1>`/`<h2>`!
12. **`/orders/[orderId]`** — `app/orders/[orderId]/page.tsx` → `OrderDetailView` (`476` lines), `OrderTimeline`. Unauth gate (`<h3>` `"Sign in to view this order"`). **Defect:** missing `<h1>`/`<h2>`!

---

## 6. Complete Visual Defects & Inconsistencies List (Priority Inputs for Redesign)

| # | Severity | Finding | Exact Location / Evidence |
|---:|:---:|---|---|
| 1 | **High** | **Tablet `768×1024` header overflow & multi-line wrapping** across ALL 6 tested routes (`right=772.41px > 768px`, clips `"Sign in"`). | `Navbar.tsx` — switches to desktop nav at `md:` (`768px`) instead of `lg:` (`1024px`). |
| 2 | **Medium** | **Missing `<h1>`/`<h2>` on all 6 unauthenticated protected routes** (accessibility / heading-hierarchy defect). | `EmptyState` in `States.tsx:20` renders `<h3>` directly inside `<main>` with no page heading. |
| 3 | **Medium** | **33 hardcoded `#fbf8f3` color usages** and **~15 duplicated inline primary button `<Link>` classes** bypassing `<ButtonLink>` / `text-ivory`. | `AccountDashboard`, `ConstraintLedgerView`, `AssistantResultCards`, `AssistantView`, `CartView`, `DishCard`, `CheckoutView`, `DiscoveryPreview`, `AssistantIntroSection`, `Navbar`, `OrdersListView`, `OrderDetailView`, `OrderTimeline`, `Button`, `ZuviLogo`. |
| 4 | **Low** | **Stale copy in `DiscoveryPreview.tsx:13`:** `"once live browsing connects."` | `apps/genie-web/src/components/dashboard/DiscoveryPreview.tsx:13`. |
| 5 | **Low** | **No standalone `/dishes/[id]` page** — dish details live inline in `DishCard` modal/action. | Route inventory (`app/dishes/` has API routes only, no `page.tsx`). |
| 6 | **Low** | **Touch target height below `44px`** on `DishCard` `Add` button (`h-8` = `32px`), `Navbar` desktop buttons (`h-9` = `36px`), and `Button size="sm"` (`h-9` = `36px`). | `DishCard.tsx:133`, `Button.tsx:18`, `Navbar.tsx:137`. |
| 7 | **Low** | **Unoptimized large static hero JPEGs** (`724–797 KB` each = `2.23 MB` total, `images: { unoptimized: true }`). | `apps/genie-web/public/images/*.jpg` + `next.config.ts:7`. |
| 8 | **Low** | **Previously observed minor card badge clipping** at `390px` mobile in `AssistantResultCards` (from Phase 6.7 evidence). | `evidence/phase-6.7/04–05`. |

---

## 7. Complete Component Inventory (38 Components) & Redesign Preservation Guide

- **Keep & reuse (strong logic/accessibility):**
  - `auth/AuthProvider.tsx`, `cart/CartProvider.tsx` (state & session providers)
  - `trust/OrderAssurancePassportCard.tsx` (core differentiator — restyle tokens only)
  - `orders/OrderStatusBadge.tsx`, `orders/OrderTimeline.tsx` (honest simulated lifecycle UI)
  - `ui/ConfirmDialog.tsx` (accessible Escape + checkbox safety confirmation modal)
  - `ui/FormField.tsx`, `ui/Badge.tsx`, `ui/Surface.tsx`, `ui/States.tsx`, `ui/FoodImage.tsx` (upgrade `EmptyState` heading level option + standardize button usage)
  - `assistant/AssistantMarkdown.tsx` (safe zero-`dangerouslySetInnerHTML` renderer)
  - `brand/ZuviLogo.tsx` (replace hardcoded SVG hexes with CSS vars if adding themes/dark mode)
  - `catalog/CatalogFallbackThumb.tsx` (honest missing-photo treatment)
- **Restyle / streamline during redesign:**
  - `layout/AppShell.tsx`, `layout/Navbar.tsx` (**fix `md:` → `lg:`!**), `layout/Sidebar.tsx`, `layout/Footer.tsx`
  - `dashboard/WelcomeHero.tsx`, `dashboard/DiscoveryPreview.tsx`, `dashboard/AssistantIntroSection.tsx`, `trust/AssuranceConceptSection.tsx`
  - `ui/Button.tsx` (ensure `ButtonLink` supports `next/link` for client-side nav instead of raw `<a>` tags, eliminating the 15 inline `<Link className="...bg-forest...">` duplicates!)
- **Feature views (keep data contracts, redesign layout/visuals):**
  - `auth/LoginForm.tsx`, `auth/SignupForm.tsx`
  - `account/AccountDashboard.tsx`, `account/ProfileForm.tsx`, `account/AddressManager.tsx`, `account/ConstraintLedgerView.tsx`
  - `catalog/RestaurantDiscoveryClient.tsx`, `catalog/RestaurantDetailClient.tsx`, `catalog/DishCard.tsx`
  - `cart/CartView.tsx`, `checkout/CheckoutView.tsx`
  - `orders/OrdersListView.tsx`, `orders/OrderDetailView.tsx`
  - `assistant/AssistantView.tsx`, `assistant/AssistantResultCards.tsx`

---

## 8. Screenshot Inventory

- **Host-verified latest live screenshot (`BROWSER_HOST_FACTS`):**
  - `C:\Users\Maya P\.gemini\antigravity\brain\34b650fc-932f-49d4-b316-80982824c040\browser_evidence\ba6e60a7-5cbd-433b-bd61-f5ff32338e19\final_step_26.png`
- **Additional live audit captures reported by browser subagent (unauth `http://localhost:3000`, `1440×900` / `768×1024` / `390×844`):**
  - `/` (`1440×900`, `390×844`), `/restaurants` (`1440×900`, `768×1024`), `/restaurants/R001` (`1440×900`), `/assistant` (`1440×900`, `390×844`), `/login` (`1440×900`) — stored under `C:\Users\Maya P\.gemini\antigravity\brain\ba6e60a7-5cbd-433b-bd61-f5ff32338e19\browser_sandbox\screenshots\`.
- **Prior authenticated live-Neon evidence captures (already inspected in Phase 6.8.5.1):**
  - `evidence/phase-6.5/` (3 PNGs: OAP Passport desktop/mobile, Smart Cart)
  - `evidence/phase-6.6/` (5 PNGs: My Orders, Order Details, Simulated Tracking)
  - `evidence/phase-6.7/` (5 PNGs: Ask Zuvi live Gemini + MCP + safety refusal)

---

**Audit complete. Local daemon servers (`4000`, `4100`, `3000`) have been stopped. Waiting for your approval and design direction before beginning the redesign.**
