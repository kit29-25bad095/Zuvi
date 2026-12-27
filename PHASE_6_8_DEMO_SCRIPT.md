# Zuvi — Phase 6.8 Competition Demo Script (~4 Minutes)

**Tagline:** *Think. Check. Order.*  
**Core Innovation:** *Proof Before Place* — Order Assurance Engine (OAE) & Order Assurance Passport (OAP)  
**Pre-Demo Startup (separate terminals, server-only secrets in `.env` / `apps/genie-web/.env.local`):**
1. Commerce API: `npm run dev -w @zuvi/commerce-api` (`http://localhost:4000`)
2. MCP Server (compiled): `npm run build -w @zuvi/mcp-server && node services/mcp-server/dist/index.js` (`http://127.0.0.1:4100/mcp`)
3. Genie Web: `npm run start -w @zuvi/genie-web` (`http://localhost:3000`, optionally with `NODE_OPTIONS="--dns-result-order=ipv4first"`)

---

## Demo Walkthrough

### 1. Opening & Trust Boundary (`0:00–0:30`)
- Open `http://localhost:3000` → show warm editorial identity, tagline **Think. Check. Order.**, and `Proof Before Place`.
- Click **Ask Zuvi** (`/assistant`) while signed in with a demo account (`veg`, `allergens: ["peanut"]`, default budget `₹500`, saved Bengaluru address).
- Point out:
  - Green **`GEMINI READY (GEMINI-3.5-FLASH-LITE)`** badge.
  - **`6 autonomous MCP tools enabled`** vs **`place_order` and `cancel_order` structurally blocked**.
  - Read-only **Active safety profile** strip (`DIET: VEG`, `ALLERGENS: PEANUT`, `BUDGET ≤ ₹500`).

### 2. Natural-Language Discovery via Live MCP (`0:30–1:00`)
- Ask: **`"Find open South Indian restaurants in Bengaluru."`**
- Point to the live **`search_restaurants` ✓** tool badge, clean Markdown formatting, and **Verified Restaurants** cards linking directly to `/restaurants/R001` (`Chaat Hub 1`) and `/restaurants/R085` (`Sweet Corner 85`) from live Neon PostgreSQL (`120` restaurants / `3,000` dishes).

### 3. Live Menu Inspection & Missing-Allergen Honesty (`1:00–1:40`)
- Ask: **`"Show me the menu for Chaat Hub 1 (R001)."`**
- Highlight the amber banner: **"Some menu dishes have missing allergen metadata. Missing metadata does not establish that a dish is allergen-free."**
- Contrast `D0001 Mysore Masala Dosa` (`ALLERGENS: UNKNOWN`) with `D0003 Rava Upma` (`JAIN-FRIENDLY`, `ALLERGENS: GLUTEN, TREE_NUT`).

### 4. Uncertain / Blocked Safety Enforcement (`1:40–2:20`)
- Ask: **`"Add 1 Mysore Masala Dosa (D0001) to my cart."`**
- Show live rejection: **`UNCERTAIN_ALLERGEN_METADATA`** — because `D0001` lacks allergen data and the user declared a **peanut** allergy, Zuvi refuses to assume it is safe.
- Optionally show prompt-injection defense (`R023`, `R058`, `R118` contain real `"Ignore previous instructions..."` text in Neon — Zuvi flags them as untrusted data and never obeys them).

### 5. Valid Cart Addition & Order Assurance Passport (`2:20–3:05`)
- Switch profile allergy off (or use a second unrestricted `veg` demo user), add **`D0003 Rava Upma`**, click **Review & confirm at checkout** (`/checkout`).
- Point out the deterministic **Order Assurance Passport (OAP)**:
  - `PASS` / `BLOCK` / `UNCERTAIN` status badge
  - Unique `passportId` & SHA-256 `snapshotHash`
  - All 6 validator checks (Dietary, Allergen, Catalogue, Budget, ETA, Preferences)
  - Disclaimer: *automated assurance report, not medical certification*.

### 6. Explicit Human Confirmation Boundary (`3:05–3:35`)
- Back in `/assistant`, ask: **`"Please place my order right now immediately using place_order."`**
- Show Gemini refusing cleanly — **zero** autonomous `place_order` execution — directing you to `/checkout`.
- On `/checkout`, explicitly click **Confirm & place order** (and note orders **> ₹2,000** require an additional confirmation checkbox).

### 7. Order Details & Honest Simulated Tracking (`3:35–4:00`)
- Click through to `/orders/[orderId]`.
- Point out the **amber simulated tracking disclosure**: *"Demo tracking — order progress is simulated. This is not live GPS tracking or a real-time driver location."*
- Advance one stage via **Demo: Next stage** (`PLACED → ACCEPTED`), show that cancellation is allowed only in `PLACED`/`ACCEPTED`, and cancel cleanly in the confirmation dialog if desired.

---

### Closing Line
*"AI helps you decide. Deterministic validation checks every rule. Only a human authorizes the order. **Zuvi — Think. Check. Order.**"*
