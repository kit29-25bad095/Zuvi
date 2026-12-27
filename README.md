# Zuvi — The Trustworthy AI Food Ordering Agent

**Think. Check. Order.**

Core principle: **Proof Before Place.**

Zuvi is a full-stack AI-assisted food ordering platform built on a real **Neon PostgreSQL** catalogue (120 restaurants, 3,000 dishes). Users can browse menus, save dietary and allergen rules in a persistent Constraint Ledger, chat with an AI ordering assistant powered by **Google Gemini** and the **Model Context Protocol (MCP)**, and review a deterministic **Order Assurance Passport (OAP)** before confirming any order.

The AI assistant helps with discovery, cart management, and previews, but **deterministic backend validation is always the final authority** — and consequential actions (`place_order`, `cancel_order`) are structurally blocked from autonomous AI execution.

---

## Architecture

```text
Browser (Next.js 15 / React 19 UI)
   │  HttpOnly SameSite=Lax cookie (zuvi_session) + CSRF Origin/Host check
   ▼
Genie Web (apps/genie-web) — Next.js BFF + Server-Side Gemini Orchestrator
   ├── REST via commerce-bff.ts (strict path guard, no redirects, 10s timeout) ──► Commerce API (services/commerce-api)
   └── Streamable HTTP JSON-RPC 2.0 (6-tool allowlist) ──► MCP Server (services/mcp-server) ──► Commerce API
                                                                                                   │
                                                                         Order Assurance Engine ───┤
                                                                         (packages/order-assurance)│
                                                                                                   ▼
                                                                                     Neon PostgreSQL (Drizzle ORM)
                                                                                     (packages/database)
```

- **Monorepo Layout:**
  - `apps/genie-web/` — Next.js 15 App Router frontend, 33 server-side BFF routes (including `GET /api/health`), and Gemini orchestrator
  - `services/commerce-api/` — Express 5 API (auth, profile, addresses, constraint ledger, restaurants, dishes, cart, order preview/confirmation, simulated tracking, cancellation)
  - `services/mcp-server/` — Stateless Streamable HTTP MCP server (`@modelcontextprotocol/server@2.6.0`) exposing 8 ordering tools with per-request `CommerceApiClient` isolation
  - `packages/database/` — Drizzle ORM schema, Neon serverless client, migrations, and dataset seed script (compiled to `dist/`)
  - `packages/order-assurance/` — Pure deterministic Order Assurance Engine (6 validators: catalogue, diet, allergen, budget, ETA, preference), Constraint Ledger logic, and Order Assurance Passport generator (compiled to `dist/`)
  - `tests/unit/` — 14 unit test suites (123 tests) + `@zuvi/order-assurance` suite (34 tests) = **157 tests**
  - `evals/custom-tests/phase68-benchmark.ts` — 30-scenario live end-to-end reliability & safety benchmark
  - `.railway/railway.ts` — Railway Infrastructure as Code definition (single-instance private mesh topology)

---

## Key Features & Safety Guarantees

- **Real Catalogue:** Live queries against Neon PostgreSQL (`120` restaurants, `3,000` dishes) — no mock listings.
- **Persistent Constraint Ledger:** Versioned optimistic-locking constraint store protecting dietary and allergen rules from silent relaxation.
- **Deterministic Order Assurance Engine (OAE) & Passport (OAP):**
  - Enforces `BLOCK > UNCERTAIN > PASS`.
  - **Missing or empty allergen metadata never evaluates as safe** for users with declared allergies (`UNCERTAIN`).
  - Single-use preview confirmation IDs invalidated on cart or ledger changes; authoritative server pricing only.
  - High-value orders (`> ₹2,000`) require explicit extra confirmation (`extraConfirmed: true`).
- **Gemini + MCP Guardrails:**
  - Server-side `gemini-3.5-flash-lite` (`@google/genai`, `v1beta`) with a strict 6-tool autonomous allowlist (`search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `track_order`).
  - `place_order` and `cancel_order` are **blocked** from autonomous AI calls; users confirm explicitly on `/checkout` or cancel on `/orders`.
  - Untrusted catalogue text (including prompt-injection attempts) is flagged and wrapped as untrusted data.
- **Production Security Hardening:**
  - Fail-fast `AUTH_TOKEN_SECRET` (`>= 32` chars) in production, HS256 JWT with `timingSafeEqual`.
  - Strict CORS origin allowlist (no wildcards in production), bounded `TRUST_PROXY`, in-memory rate limiting.
  - `HttpOnly`, `SameSite=Lax`, `Secure` (prod) session cookie; CSRF `Origin`/`Host` validation on mutating BFF routes.
  - `/api/eval/token` disabled by default in production (`403 EVAL_ENDPOINT_DISABLED`).

---

## Tech Stack

- **Frontend / BFF:** Next.js 15, React 19, TypeScript 5.8, Tailwind CSS v4, Zod 4
- **Backend / MCP:** Node.js, Express 5, TypeScript 7, `@modelcontextprotocol/server` 2.6, Zod 4
- **Database:** Neon PostgreSQL, Drizzle ORM, `@neondatabase/serverless`
- **AI:** Google Gemini API (`@google/genai`, default model `gemini-3.5-flash-lite`)
- **Deployment Config:** Railway Infrastructure as Code (`.railway/railway.ts`, Railpack, Singapore `asia-southeast1-eqsg3a`)

---

## Local Setup & Commands

1. **Install dependencies:**
   ```bash
   npm ci --include=dev
   ```
2. **Configure environment variables** (copy names from [`.env.example`](.env.example); never commit real secrets):
   - Root `.env`: `DATABASE_URL` (required), `AUTH_TOKEN_SECRET` (optional locally, required `>= 32` chars in production)
   - `apps/genie-web/.env.local`: `GEMINI_API_KEY` (required for `/assistant`), `GEMINI_MODEL` (optional, defaults to `gemini-3.5-flash-lite`)
3. **Build shared packages first, then services & frontend:**
   ```bash
   npm run build -w @zuvi/database
   npm run build -w @zuvi/order-assurance
   npm run build -w @zuvi/commerce-api
   npm run build -w @zuvi/mcp-server
   npm run build -w @zuvi/genie-web
   ```
4. **Run services locally (3 terminals):**
   - `node services/commerce-api/dist/index.js` (`http://localhost:4000`)
   - `node services/mcp-server/dist/index.js` (`http://127.0.0.1:4100/mcp`)
   - `npm run start -w @zuvi/genie-web` (`http://localhost:3000`)
5. **Typechecks & unit tests:**
   ```bash
   npm run typecheck -w @zuvi/database
   npm run typecheck -w @zuvi/order-assurance
   npm run typecheck -w @zuvi/commerce-api
   npm run typecheck -w @zuvi/mcp-server
   npm run typecheck -w @zuvi/genie-web
   npm test -w @zuvi/order-assurance
   node --import tsx tests/unit/commerce-api-client.test.ts
   node --conditions=react-server --import tsx tests/unit/commerce-bff-security.test.ts
   node --conditions=react-server --import tsx tests/unit/phase63-auth-schemas.test.ts
   ```
   *(All 14 suites live under `tests/unit/`.)*

---

## Honest Limitations

- **Simulated order tracking:** Order lifecycle updates (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED`) and ETAs are deterministically simulated (`isSimulated: true`), not live restaurant dispatch or GPS tracking.
- **Single-instance in-memory state:** Assistant conversation history (`session-store.ts`) and Commerce API rate-limit buckets (`rate-limit.middleware.ts`) live in memory and reset on server restarts. Scaling beyond `replicas: 1` requires moving them to a shared store (e.g. Redis).
- **Dataset allergen gaps:** A substantial portion of the imported dataset has missing/empty allergen metadata; Zuvi surfaces these honestly as `UNCERTAIN` rather than treating them as allergen-free.
- **Not medical advice:** Order Assurance Passports are automated deterministic checks over catalogue metadata, not medical certifications.
- **Deployment status:** Railway IaC (`.railway/railway.ts`) is validated locally against `railway@3.26.0` SDK types and graph evaluation; live Railway linking (`railway config plan`) and cloud runtime deployment are pending.

---

## Documentation

- Deployment & IaC Guide: [`PHASE_6_8_4_ENVIRONMENT_PREPARATION.md`](PHASE_6_8_4_ENVIRONMENT_PREPARATION.md)
- Railway IaC Validation: [`PHASE_6_8_4_2_RAILWAY_IAC_VALIDATION.md`](PHASE_6_8_4_2_RAILWAY_IAC_VALIDATION.md)
- Pre-Push Security & Release Audit: [`PHASE_6_8_5_GIT_RELEASE_AUDIT.md`](PHASE_6_8_5_GIT_RELEASE_AUDIT.md)
- Security Assessment: [`PHASE_6_8_SECURITY.md`](PHASE_6_8_SECURITY.md)
- Evaluation Report & Benchmark: [`PHASE_6_8_EVALUATION.md`](PHASE_6_8_EVALUATION.md)
- Demo Script: [`PHASE_6_8_DEMO_SCRIPT.md`](PHASE_6_8_DEMO_SCRIPT.md)
