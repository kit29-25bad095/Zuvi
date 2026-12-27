# Zuvi — Phase 6.8 Repository & Integration Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Audit Date:** 2026-12-27  
**Mode:** Read-only inspection of application code (no product rewrites, no schema changes, no Git operations).

---

## 1. Architecture & Component Verification

| Layer | Path | Verified Status |
|---|---|---|
| **Next.js 15 Frontend & BFF** | `apps/genie-web/` | **Complete** — 12 pages (`/`, `/restaurants`, `/restaurants/[id]`, `/cart`, `/checkout`, `/orders`, `/orders/[orderId]`, `/preferences`, `/account`, `/assistant`, `/login`, `/signup`) and 32 BFF route handlers. |
| **Commerce API (Express + Drizzle)** | `services/commerce-api/` | **Complete** — 11 route modules, 11 service modules, HMAC-SHA256 JWT `requireAuth`, OAE integration, atomic order confirmation, simulated tracking & cancellation. |
| **MCP Server (Stateless Streamable HTTP)** | `services/mcp-server/` | **Complete** — `@modelcontextprotocol/server@2.6.0` at `/mcp` exposing all 8 tools (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`) with per-request `Authorization` isolation. |
| **Order Assurance Engine & Passport** | `packages/order-assurance/` | **Complete** — 6 deterministic validators (`diet`, `allergen`, `catalogue`, `budget`, `eta`, `preference`), persistent `ConstraintLedger`, `OAP` generator with SHA-256 `snapshotHash`. |
| **Database Schema & Live Dataset** | `packages/database/` + Neon | **Complete** — 12 schema modules synchronized; live Neon holds **`120` restaurants** (20 per city across 6 cities; `111` open / `9` closed), **`3,000` dishes** (`768` Jain-friendly, `875` missing/empty allergens), `0` leftover synthetic eval users. |
| **Gemini Integration** | `apps/genie-web/src/lib/assistant/` | **Complete** — `@google/genai@^3.12.0`, `apiVersion: "v1beta"`, persistent default `gemini-3.5-flash-lite`, `thoughtSignature` preservation, structural 6-tool allowlist (`place_order` / `cancel_order` blocked), safe React Markdown renderer. |
| **Evidence Archive** | `evidence/phase-6.2` → `phase-6.8` | **Complete** — 24 screenshots from Phases 6.2–6.7 + `evidence/phase-6.8/benchmark-results.json`. |

---

## 2. Prioritized Audit Findings

### P0 — Required Before Public Production Launch
1. **`AUTH_TOKEN_SECRET` unset in `.env`** (`services/commerce-api/src/utils/token.ts:24-48`): Ephemeral dev secret resets active tokens on restart. Production mode throws intentionally unless `>= 32 chars` secret is configured.
2. **Unrestricted `cors()` & no auth/order rate limiting on Commerce API** (`services/commerce-api/src/index.ts:19`): Restrict CORS to explicit trusted origins and add rate limiting before exposing externally.
3. **`/api/eval/token` publicly mounted** (`services/commerce-api/src/routes/eval.routes.ts`): Must be disabled or protected by an internal secret outside competition/eval environments.

### P1 — Non-Blocking Functional & Scalability Gaps
4. **`GET /api/orders/:orderId` omits `passportId` / OAP snapshot:** Order detail page honestly states the historical passport reference is not returned by that endpoint.
5. **`POST /api/orders/preview` omits `assuranceReport` on `422`:** `/checkout` falls back to `/api/assurance/evaluate` for full `BLOCK`/`UNCERTAIN` OAP cards; `/assistant` surfaces `safetyNotices` directly.
6. **In-memory assistant conversation store & rate limiter** (`session-store.ts`): Resets on restart and is single-instance only. Migrate to Redis/PostgreSQL for horizontal scaling.

### P2 — Hygiene & Minor Polish
7. **Empty placeholder packages:** `packages/shared/` and `packages/policy-engine/` contain only `.gitkeep`. Active schemas live in `packages/order-assurance/`, `apps/genie-web/src/lib/schemas/`, and `services/mcp-server/src/tools/`.
8. **Minor UI polish items:** `---` renders as literal text in `AssistantMarkdown.tsx`; narrow `390px` mobile cards clip star rating/`ALLERGENS: GLUTEN, TREE_NUT` pills inside `overflow-hidden`; `Cancel order` button border color on `/orders/[orderId]` is overridden by ghost variant's `border-transparent`.
9. **Local hotspot network variance & MCP dev runner:** Mobile hotspot occasionally causes `>10s` Neon cold-connect timeouts (`504 UPSTREAM_TIMEOUT`); `npm run dev -w @zuvi/mcp-server` (`tsx watch`) stalled on Windows (compiled `node services/mcp-server/dist/index.js` runs instantaneously).

---

## 3. Existing Test Baseline Verified
- **Unit, OAE, BFF & MCP suites:** **`142/142` passed** (exit `0`):
  - `engine.test.ts`: `8/8`
  - `validators.test.ts`: `26/26`
  - `commerce-api-client.test.ts`: `21/21`
  - `mcp-server-client-integration.test.ts`: `5/5`
  - `discovery-tools.test.ts`: `8/8`
  - `cart-tools.test.ts`: `9/9`
  - `order-tools.test.ts`: `11/11`
  - `tracking-tools.test.ts`: `13/13`
  - `commerce-bff-security.test.ts`: `11/11`
  - `phase63-auth-schemas.test.ts`: `7/7`
  - `phase64-catalog-schemas.test.ts`: `4/4`
  - `phase65-commerce-schemas.test.ts`: `5/5`
  - `phase66-orders-schemas.test.ts`: `4/4`
  - `phase67-assistant-security.test.ts`: `10/10`
- **Workspace typechecks & diff check:** `fe=0`, `api=0`, `db=0`, `mcp=0`, `diff=0`.
- **Production build & secret scan:** `next build` exit `0` (`32/32` static pages), `STATIC_BUNDLE_CLEAN: 0 leaks found`.
