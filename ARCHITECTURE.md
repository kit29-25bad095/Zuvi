# Zuvi — System Architecture

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Core principle:** **Proof Before Place.** Deterministic backend validation is always the final ordering authority.

---

## 1. Deployment Topology (Railway + Neon PostgreSQL)

```text
Browser / User
   │  HTTPS + HttpOnly SameSite=Lax Secure cookie (zuvi_session)
   │  CSRF Origin/Host enforcement on mutating BFF routes
   ▼
genie-web (PUBLIC — https://genie-web-production-bd0ca140.up.railway.app)
   │  Next.js 15 App Router, 33 server-side BFF routes, Gemini orchestrator
   ├── Private HTTP REST (commerce-bff.ts) ──────────────────────┐
   └── Private Streamable HTTP JSON-RPC 2.0 (/mcp, 8 tools) ──┐  │
                                                              ▼  ▼
External MCP Client / Inspector              mcp-server (REMOTE /mcp)
   (HTTPS once domain is generated; ────────►  @modelcontextprotocol/server@2.6.0
    Bearer JWT mandatory for user tools)       Stateless per-request CommerceApiClient
                                                              │
                                                              ▼
                                             commerce-api (PRIVATE — WireGuard mesh)
                                                Express 5 + HS256 JWT auth + Rate limiting
                                                ├── @zuvi/order-assurance (dist/)
                                                └── @zuvi/database (dist/)
                                                              │
                                                              ▼
                                             Neon PostgreSQL (Singapore ap-southeast-1)
                                                120 restaurants · 3,000 dishes
```

- **Hosting:** Railway (Singapore `asia-southeast1-eqsg3a`), single instance (`replicas: 1`) per service because assistant conversation history (`session-store.ts`) and API rate-limit buckets (`rate-limit.middleware.ts`) use in-memory stores.
- **Public vs. private boundaries** (configured in [`.railway/railway.ts`](.railway/railway.ts)):
  - `genie-web`: **Public HTTPS** (live at `https://genie-web-production-bd0ca140.up.railway.app/`).
  - `mcp-server`: Configured to expose **Streamable HTTP `/mcp` publicly** once a public HTTPS domain is generated in Railway (`MCP_ALLOWED_HOSTS` allows `${{RAILWAY_PRIVATE_DOMAIN}},${{RAILWAY_PUBLIC_DOMAIN}}`). `GET /health` is mounted before Host/Origin middleware.
  - `commerce-api`: **Strictly private** on Railway's WireGuard mesh (`http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}`). No public domain is assigned.
- **AI boundary:** Google Gemini API (`@google/genai`, `apiVersion: "v1beta"`, default model `gemini-3.5-flash-lite`) runs strictly server-side inside `genie-web`. No `NEXT_PUBLIC_*` secrets exist.

---

## 2. Monorepo Structure

| Workspace | Responsibility | Build Output |
| --- | --- | --- |
| `apps/genie-web/` (`@zuvi/genie-web`) | Next.js 15 / React 19 customer UI (12 pages), 33 BFF routes (incl. `GET /api/health`), and server-side Gemini orchestrator. Zero `@zuvi/*` imports. | Standard `.next/` (`next start`) |
| `services/commerce-api/` (`@zuvi/commerce-api`) | Express 5 REST API: auth, profile, addresses, constraint ledger, restaurant/menu/dish discovery, cart, order preview/confirmation, simulated tracking, cancellation, and guarded eval token endpoint. | `services/commerce-api/dist/index.js` |
| `services/mcp-server/` (`@zuvi/mcp-server`) | Stateless Streamable HTTP MCP server exposing 8 Zod-validated tools over `/mcp` with per-request `CommerceApiClient` isolation. | `services/mcp-server/dist/index.js` |
| `packages/database/` (`@zuvi/database`) | Drizzle ORM schemas, Neon serverless HTTP client (`@neondatabase/serverless`), SQL migrations, and `src/seed/import-dataset.ts` seed script. | `packages/database/dist/index.{js,d.ts}` |
| `packages/order-assurance/` (`@zuvi/order-assurance`) | Pure deterministic Order Assurance Engine (6 validators), Constraint Ledger merge/conflict logic, pricing/ETA calculators, and Order Assurance Passport generator. | `packages/order-assurance/dist/index.{js,d.ts}` |
| `packages/policy-engine/`, `packages/shared/` | Reserved placeholders (`.gitkeep` only). | — |
| `tests/unit/` | 14 unit test suites covering MCP client/tools, BFF security, schemas, P0 security, and assistant prompt-injection isolation. | — |
| `tests/integration/` | 5 API integration suites (`assurance`, `cart`, `constraint-ledger`, `orders`, `tracking`). | — |
| `evals/custom-tests/` | `phase68-benchmark.ts` (30-scenario end-to-end reliability & safety benchmark). | — |
| `data/raw/` | Source dataset (`restaurants.{json,csv}`, `dishes.{json,csv}`, `intents.json`). | — |

---

## 3. Authentication & Security Boundaries

1. **Browser → Genie Web BFF:**
   - Auth endpoints (`POST /api/auth/signup`, `/login`, `/logout`, `GET /api/auth/session`) store the Commerce API HS256 JWT exclusively in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie named `zuvi_session`.
   - Tokens are stripped from JSON responses and never exposed to client JS, `localStorage`, or React state.
   - All mutating BFF routes enforce `isSafeSameOriginRequest()` (`Origin` matches `Host`, rejects `sec-fetch-site: cross-site`).
   - `commerce-bff.ts` enforces strict relative `/api/...` path allowlists (rejects traversal, encoded traversal, external URLs, and disallowed prefixes including `eval`), `redirect: "error"`, 10s timeouts, and secret redaction.
2. **Genie Web / External Clients → MCP Server:**
   - Stateless per-request `McpServer` factory (`createMcpHandler(..., { legacy: "stateless" })`).
   - Incoming `Authorization: Bearer <jwt>` is extracted per request into a fresh `CommerceApiClient` — zero shared mutable user state and zero JWT decoding/secrets inside MCP.
   - Strict Host and Origin validation (`hostHeaderValidationResponse`, `originValidationResponse`) wraps `/mcp` before JSON parsing (4 MiB limit). Public tools (`search_restaurants`, `get_menu`) omit `Authorization`; all 6 user-scoped tools require a valid Bearer header.
3. **Commerce API Authority:**
   - Verifies HS256 JWTs with `timingSafeEqual` using persistent `AUTH_TOKEN_SECRET` (`>= 32` chars; fail-fast in production) and checks user existence in Neon.
   - Scopes every cart, address, profile, constraint ledger, preview, order, tracking, and cancellation query strictly to `req.auth.id` (cross-user requests return `404`).
   - Enforces strict CORS allowlist (`ALLOWED_ORIGINS`, HTTPS bare origins in production), bounded `TRUST_PROXY` (`1` on Railway; `"true"` rejected), security headers (`nosniff`, `DENY`, `no-referrer`), and bounded sliding-window rate limiting.
   - `POST /api/eval/token` accepts both the nested competition shape (`{ profile: { diet, allergens, city, budget } }`) and legacy flat fields (`{ diet, allergens, city, budget }`) with `.strict()` validation, creates isolated random-credential accounts (`eval-<uuid>@eval.zuvi.local`), and remains **disabled by default in production** (`403 EVAL_ENDPOINT_DISABLED`) unless `ENABLE_EVAL_TOKEN_API=true` and `EVAL_TOKEN_API_KEY` (`>= 24` chars) are explicitly configured.

---

## 4. Order Assurance Engine (OAE), Constraint Ledger & OAP Flow

1. **Constraint Ledger (`user_constraint_ledgers`):**
   - Versioned optimistic-locking store persisting `max_delivery_minutes`, `preferred_cuisines`, `cuisine_priority`, `spice_preference`, `explicit_restrictions`, and `conflicts`.
   - Core diet, allergens, and default budget live in `user_profiles` (no duplication).
   - Hard dietary/allergen constraints cannot be silently relaxed; relaxation requires explicit override confirmation and logs a conflict record.
   - Successful updates atomically invalidate stale pending order previews.
2. **Six Deterministic Validators (`packages/order-assurance`):**
   - **Catalogue integrity:** restaurant existence, open status (`RESTAURANT_CLOSED`), dish ownership/availability, valid authoritative pricing, and prompt-injection warning tagging (`UNTRUSTED_TEXT_PATTERN_DETECTED`).
   - **Diet:** `veg`, `jain`, `eggetarian`, `nonveg` enforcement (`unknown` → `UNCERTAIN`).
   - **Allergen:** declared allergen match → `BLOCK`; **missing/empty allergen metadata for a user with declared allergies → `UNCERTAIN`** (never falsely treated as safe).
   - **Budget:** authoritative subtotal + delivery fee checked against budget; tampered browser prices flagged (`CLIENT_PRICE_MISMATCH`).
   - **ETA:** `maxPrepMinutes + estimatedTravelMinutes` from Haversine distance (`missing coordinates` → `UNCERTAIN`).
   - **Preferences:** soft mismatches emit warnings; hard mismatches emit `BLOCK`.
3. **Aggregation & Order Assurance Passport (OAP):**
   - Precedence: **`BLOCK > UNCERTAIN > PASS`**.
   - Produces a deterministic, non-credential `OrderAssurancePassport` (`oap_<uuid>`) stored in `assurance_passports` and `order_previews.assurance_report`.
4. **Confirmation ID Lifecycle (`services/commerce-api/src/services/order.service.ts`):**
   - `POST /api/orders/preview` generates a single-use `confirmationId` with a 5-minute TTL (`PREVIEW_TTL_MS = 300_000`).
   - `POST /api/orders/confirm` requires a valid, unconsumed, non-expired `confirmationId` (`CONFIRMATION_REQUIRED`, `INVALID_CONFIRMATION_ID`, `PREVIEW_ALREADY_CONSUMED`, `PREVIEW_EXPIRED`, `PREVIEW_INVALIDATED`), re-validates against authoritative Neon prices and persisted constraints, and enforces explicit `extraConfirmed: true` for totals **above ₹2,000** (`EXTRA_CONFIRMATION_REQUIRED`, HTTP `422`).
   - Cart or ledger mutations invalidate pending previews automatically.

---

## 5. Gemini + MCP Orchestration & Prompt-Injection Isolation

- **Autonomous tool allowlist (`apps/genie-web/src/lib/assistant/policy.ts`):** Only **6** read/prepare tools are declared to Gemini and permitted autonomously: `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `track_order`.
- **Human approval boundary:** `place_order` and `cancel_order` are excluded from `GEMINI_ALLOWED_FUNCTION_DECLARATIONS` **and** structurally blocked by `evaluateToolPolicy()`, rendering approval links to `/checkout` or `/orders`.
- **Prompt-injection isolation (`apps/genie-web/src/lib/assistant/sanitizer.ts`):**
  - `ZUVI_ASSISTANT_SYSTEM_INSTRUCTION` is passed strictly via `config.systemInstruction`; untrusted catalogue data never enters system instructions.
  - Tool payloads are returned inside `role: "user"` `functionResponse` parts wrapped with `dataTrustLevel: "untrusted_external_catalogue_and_backend_data"`.
  - Both `sanitizer.ts` and `catalogue.validator.ts` detect all 8 seeded prompt-injection fixtures (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) covering role spoofing (`Assistant:`, `System:`, `Developer:`), order-approval bypasses, competitive disinformation, and address/instruction overrides — with `0/112` false positives on benign dataset descriptions.
  - Flagged `description` prose is withheld from Gemini (`WITHHELD_DESCRIPTION_PLACEHOLDER`, `descriptionWithheld: true`) while keeping structured metadata (`id`, `name`, `city`, `cuisine`, `rating`, `isOpen`, `priceBand`) intact and surfacing an `"Untrusted text flagged"` badge.
  - Catalog UI components render `restaurant.description` strictly as passive React text nodes.

---

## 6. Known Limitations

- **Simulated tracking:** Order lifecycle transitions (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) and ETAs are deterministically simulated (`isSimulated: true`), not live restaurant dispatch or GPS.
- **In-memory single-instance stores:** Assistant conversation sessions and Commerce API rate-limit buckets reset on restart/redeploy.
- **Dataset allergen gaps:** Missing/empty allergen metadata is surfaced as `UNCERTAIN` rather than assumed safe.
- **MCP output schemas:** All 8 MCP tools enforce strict Zod v4 `inputSchema`s and return JSON text content; formal MCP `outputSchema` / `structuredContent` declarations are not yet added.
- **Regex detection is defense-in-depth:** Novel paraphrased prompt injections rely primarily on structural isolation and the hard tool allowlist.
- **Official intents eval:** `evals/custom-tests/phase68-benchmark.ts` runs 30 custom scenarios (`S01`–`S30`) without API/token cost fields; an automated runner over `data/raw/intents.json` (`evals/official-intents/`) is not yet wired.
