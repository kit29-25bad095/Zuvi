# Zuvi — Phase 6.8.4 / 6.8.4.1 Production Environment Preparation

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Updated:** 2026-12-27 (Phase 6.8.4.1 Railway IaC & Networking Audit)  
**Mode:** Production environment preparation only (no Railway account created, no project linked, no `config apply` or deployment performed, no Neon schema/data modified, no secrets exposed, no Git commits/pushes).

---

## 1. Verified Target Architecture

- **Hosting Platform:** Railway Hobby
- **Region:** Singapore (`asia-southeast1-eqsg3a`)
- **Database:** Existing managed **Neon PostgreSQL** in Singapore (`ap-southeast-1`; 120 restaurants, 3,000 dishes — unchanged)
- **Topology:** **Single-instance (`replicas: 1`)** per service.
  - Required because `apps/genie-web/src/lib/assistant/session-store.ts` and `services/commerce-api/src/middleware/rate-limit.middleware.ts` are in-memory stores.
  - **Operational note:** In-memory assistant conversation sessions and API rate-limit buckets **reset whenever a container restarts or redeploys**.
- **Public vs. Private Exposure:**
  1. `genie-web` — **PUBLIC** (auto-provisioned Railway HTTPS domain, e.g. `https://<generated>.up.railway.app`)
  2. `commerce-api` — **PRIVATE** (`*.railway.internal` WireGuard mesh; no public domain required)
  3. `mcp-server` — **PRIVATE** (`*.railway.internal` WireGuard mesh; enable a public domain only if demonstrating an external MCP client such as MCP Inspector)
- **AI Boundary:** All Google Gemini API calls remain strictly server-side inside `genie-web` (`@google/genai`, `apiVersion: "v1beta"`, default model `gemini-3.5-flash-lite`).

---

## 2. Railway Infrastructure as Code Structure (`.railway/railway.ts`)

Legacy `railway.json` and `railway.toml` files are **deprecated by Railway** (hard cutoff: January 1, 2027) and new services cannot opt into them.

- **Removed legacy files:**
  - `services/commerce-api/railway.json` *(deleted)*
  - `services/mcp-server/railway.json` *(deleted)*
  - `apps/genie-web/railway.json` *(deleted)*
- **Single authoritative configuration file:**
  - [`.railway/railway.ts`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/.railway/railway.ts) — defines all three services (`commerce-api`, `mcp-server`, `genie-web`) inside `project("zuvi", { resources: [...] })` using `defineRailway`, `github`, `preserve`, `project`, and `service` from `"railway/iac"`.
- **No competing configuration system:** Only `.railway/railway.ts` exists (no `railway.json`, `railway.toml`, or unnecessary `Dockerfile`s).

> **Important CLI / Type-Validation Limitation:** Neither the `railway` CLI (`>= 5.42.1`) nor the `railway` npm package is currently installed in this environment, and no Railway project is linked. Therefore, `.railway/railway.ts` could **not** be validated via `railway config plan` or compiled against `railway/iac` type definitions in this phase. In particular, confirm exact SDK property placement for `build.watchPatterns`, `healthcheckTimeout`, and restart policy (`ON_FAILURE`, max retries `5`) when running `railway config plan` after linking.

---

## 3. Exact Service Definitions, Build & Start Commands

All three services build from the **monorepo root (`/`)** so npm workspaces resolve `@zuvi/database` and `@zuvi/order-assurance` from the root `package-lock.json`.

> **Important Build Finding:** Railway injects `NODE_ENV=production` during builds when set on the service. Because `typescript`, `tailwindcss`, `@tailwindcss/postcss`, and `postcss` live in `devDependencies`, all three `buildCommand`s explicitly run `npm ci --include=dev`.

| Service | Exposure | Verified Build Command | Verified Production Start Command | Health Check | Replicas |
|---|---|---|---|---|:---:|
| **`commerce-api`** | **Private** | `npm ci --include=dev && npm run build -w @zuvi/database && npm run build -w @zuvi/order-assurance && npm run build -w @zuvi/commerce-api` | `node services/commerce-api/dist/index.js` | `GET /health` | `1` |
| **`mcp-server`** | **Private** | `npm ci --include=dev && npm run build -w @zuvi/mcp-server` | `node services/mcp-server/dist/index.js` | `GET /health` | `1` |
| **`genie-web`** | **Public** | `npm ci --include=dev && npm run build -w @zuvi/genie-web` | `npm run start -w @zuvi/genie-web` (`next start`) | `GET /api/health` | `1` |

### Runtime Fixes Applied Across Phases 6.8.4 & 6.8.4.1
1. **`apps/genie-web/package.json`:** Changed `"start": "next start -p 3000"` → `"start": "next start"` so Next.js 15 automatically honors Railway's `PORT` (still defaults to `3000` locally when `PORT` is unset).
2. **`apps/genie-web/src/app/api/health/route.ts`:** Added minimal process-liveness check returning `200 { "status": "ok", "service": "genie-web" }` with `Cache-Control: no-store`.
3. **`services/mcp-server/src/config/env.ts` (`resolveMcpPort`):** Standardized MCP port handling so it:
   - Honors `MCP_PORT` when set.
   - Falls back to standard `PORT` when `MCP_PORT` is unset.
   - Defaults to `4100` when neither is set (preserving local dev defaults).
   - **Fails fast** (`"MCP_PORT and PORT must match when both are set."`) if both are configured to different values.

---

## 4. Verified Port & Private Networking Mapping

Railway private networking routes traffic over encrypted WireGuard tunnels using internal DNS (`*.railway.internal`). Internal calls must use **`http://`** (never `https://`).

| Listener Service | Listening Port Env | Bind Interface in Prod | Consumer | Reference Expression URL |
|---|---|:---:|---|---|
| **`commerce-api`** | `PORT=4000` (default `4000`) | All interfaces (`app.listen(PORT)`) | `genie-web` (BFF) | `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` |
| **`commerce-api`** | `PORT=4000` (default `4000`) | All interfaces (`app.listen(PORT)`) | `mcp-server` | `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` |
| **`mcp-server`** | `PORT=4100` (`resolveMcpPort` matches `MCP_PORT` / `PORT`, default `4100`) | All interfaces (`mcpHost=undefined` when `NODE_ENV=production`) | `genie-web` (Gemini orchestrator) | `http://${{mcp-server.RAILWAY_PRIVATE_DOMAIN}}:${{mcp-server.PORT}}/mcp` |
| **`genie-web`** | `PORT=3000` (default `3000`) | All interfaces (`next start`) | Browser (public HTTPS) | Auto-generated `https://${{genie-web.RAILWAY_PUBLIC_DOMAIN}}` |

**No Hardcoded Generated Domains:** Zero `*.up.railway.app` hostnames are hardcoded in source code or `.railway/railway.ts`.

---

## 5. Complete Environment-Variable & Reference Matrix (NAMES / EXPRESSIONS ONLY)

### `commerce-api` (Private Service)

| Variable | Value / Reference Expression | Secret? | Required in prod? | Verified Behavior |
|---|---|:---:|:---:|---|
| `NODE_ENV` | `production` | No | **Yes** | Activates fail-fast secret/CORS/eval checks |
| `PORT` | `4000` | No | **Yes** | Guarantees `${{commerce-api.PORT}}` matches listening port |
| `DATABASE_URL` | `preserve()` *(set in Railway dashboard)* | **Yes** | **Yes** | Existing Neon PostgreSQL pooled TLS string (`ap-southeast-1`) |
| `AUTH_TOKEN_SECRET` | `preserve()` *(set in Railway dashboard, `>= 32` chars)* | **Yes** | **Yes** | Persistent HS256 signing secret; fail-fast rejects missing/short/weak values |
| `ALLOWED_ORIGINS` | `https://${{genie-web.RAILWAY_PUBLIC_DOMAIN}}` | No | **Yes** | Exact public HTTPS origin (no wildcard/path/trailing slash) |
| `TRUST_PROXY` | `1` | No | **Yes** | Bounded single-hop proxy trust (`true` is rejected) |
| `ENABLE_EVAL_TOKEN_API` | *(omit / `false`)* | No | No | Disabled by default in production (`403 EVAL_ENDPOINT_DISABLED`) |
| `EVAL_TOKEN_API_KEY` | *(only if eval enabled)* | **Yes** | Conditional | Required (`>= 24` chars) only if `ENABLE_EVAL_TOKEN_API=true` |

### `mcp-server` (Private Service)

| Variable | Value / Reference Expression | Secret? | Required in prod? | Verified Behavior |
|---|---|:---:|:---:|---|
| `NODE_ENV` | `production` | No | **Yes** | Disables `127.0.0.1`-only bind; enforces strict host/origin allowlists |
| `PORT` | `4100` | No | **Yes** | Single source of truth for listener & `${{mcp-server.PORT}}` |
| `MCP_PORT` | *(omit — or match `PORT`)* | No | No | `resolveMcpPort()` falls back to `PORT` and fails fast on mismatch |
| `MCP_HOST` | *(omit in production)* | No | No | Leaving unset binds all interfaces (IPv4/IPv6 private mesh) |
| `COMMERCE_API_URL` | `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` | No | **Yes** | Validated clean `http://` URL (no creds/query/fragment) |
| `MCP_ALLOWED_HOSTS` | `${{RAILWAY_PRIVATE_DOMAIN}}` | No | **Yes** | Plain hostname only (`validateHostHeader` is port-agnostic; `/health` runs before host middleware) |
| `MCP_ALLOWED_ORIGINS` | `${{genie-web.RAILWAY_PRIVATE_DOMAIN}}` | No | **Yes** | Plain hostname only; server-to-server calls without `Origin` pass; unexpected browser origins return `403` |

### `genie-web` (Public Service — Zero `NEXT_PUBLIC_*` Secrets)

| Variable | Value / Reference Expression | Secret? | Required in prod? | Verified Behavior |
|---|---|:---:|:---:|---|
| `NODE_ENV` | `production` | No | **Yes** | Enables `Secure` flag on `HttpOnly` `zuvi_session` cookie |
| `PORT` | `3000` | No | **Yes** | Honored automatically by `next start` |
| `COMMERCE_API_URL` | `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` | No | **Yes** | Server-side BFF upstream URL |
| `MCP_SERVER_URL` | `http://${{mcp-server.RAILWAY_PRIVATE_DOMAIN}}:${{mcp-server.PORT}}/mcp` | No | **Yes** | Server-side Gemini → MCP Streamable HTTP endpoint |
| `GEMINI_API_KEY` | `preserve()` *(set in Railway dashboard)* | **Yes** | **Yes** (for `/assistant`) | Server-only Google Gemini API key |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | No | Optional | Matches verified `DEFAULT_GEMINI_MODEL` |

---

## 6. Security Audit Summary (No Protections Weakened)

- **Private networking is defense-in-depth, NOT authentication:** Even over Railway's WireGuard mesh, `commerce-api` enforces `requireAuth`, HS256 JWT verification, user ownership checks, rate limiting, and OAE/OAP validation; `mcp-server` enforces stateless per-request token forwarding and strict Host/Origin validation on `/mcp`.
- **`ALLOWED_ORIGINS`:** Rejects wildcards, HTTP in production, paths, queries, and trailing slashes. Server-to-server calls with no `Origin` header (`genie-web` BFF, `mcp-server`, health probes) pass.
- **`MCP_ALLOWED_HOSTS` / `MCP_ALLOWED_ORIGINS`:** Strictly require plain hostnames (no schemes, ports, paths, queries, fragments, credentials, or wildcards). Verified against `@modelcontextprotocol/server@2.6.0`. `/health` is mounted before `hostOriginValidation` so Railway's `healthcheck.railway.app` probe succeeds.
- **`TRUST_PROXY`:** Defaults to `false`; rejects `true`; `TRUST_PROXY=1` bounds Express IP resolution to Railway's single reverse proxy hop.
- **Cookies & CSRF:** `zuvi_session` uses `HttpOnly`, `SameSite=Lax`, and `Secure` in production. Mutating BFF routes enforce `isSafeSameOriginRequest()`.
- **Eval endpoint:** Disabled by default in production (`403 EVAL_ENDPOINT_DISABLED`).
- **Health endpoints:** Process liveness only (`GET /health` on `commerce-api` & `mcp-server`; `GET /api/health` on `genie-web`); expose zero secrets and do not fake downstream readiness.
- **Client bundle:** Zero secret values leaked in `apps/genie-web/.next/static`.

---

## 7. Required Manual Railway Dashboard / CLI Steps (When Approved)

> **Cost Estimate Disclaimer:** Railway Hobby (`$5/mo` base including `$5` usage credit) with an estimated **`~$5–$12/mo`** total for 3 small always-on Node.js services is an **estimate only**. Monitor live usage and set spending alerts/limits in Railway.

1. **Commit & push** the verified Phase 6.2–6.8.4.1 codebase to `kit29-25bad095/Zuvi` (confirm `.env` and `apps/genie-web/.env.local` remain gitignored).
2. **Install Railway CLI (`>= 5.42.1`) and `railway` package** (if using IaC CLI workflow) and create a Railway project in **Singapore (`asia-southeast1-eqsg3a`)**.
3. **Link the project & validate IaC:**
   - `railway link`
   - `railway config plan` — verify generated diff and confirm `build.watchPatterns`, `healthcheckTimeout`, and restart policy (`ON_FAILURE`, max retries `5`) match Railway's installed SDK schema before any apply!
   - *(Alternatively, configure the exact same 3 services, build/start commands, health checks, and env vars in the Railway Dashboard UI.)*
4. **Set preserved secrets** in Railway Dashboard Variables (never in Git):
   - `commerce-api`: `DATABASE_URL`, `AUTH_TOKEN_SECRET` (generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)
   - `genie-web`: `GEMINI_API_KEY`
5. **Generate public HTTPS domain on `genie-web` ONLY** (`Settings → Networking → Generate Domain`). Keep `commerce-api` and `mcp-server` private.
   - Ensure `commerce-api`'s `ALLOWED_ORIGINS` resolves cleanly to `https://<genie-web-public-domain>` (no trailing slash). If `commerce-api` deploys first before `genie-web`'s domain exists, it will fail fast on `https://` until the domain is generated and `commerce-api` restarts.
6. **Confirm region & restart policy** in Railway Dashboard (`asia-southeast1-eqsg3a`, `ON_FAILURE`, max retries `5`, single replica `1`).
7. **Post-deployment smoke test:** Check `/api/health`, `/restaurants` (`120` live Neon rows), signup/login `Set-Cookie` flags (`HttpOnly; Secure; SameSite=Lax`), CSRF check behind Railway edge, `/assistant` (`GEMINI READY`, `preview_order` OAP, `place_order`/`cancel_order` refusal), `/api/eval/token` returning `403`, then clean up the synthetic smoke-test user.

---

## 8. Unresolved Limitations Requiring Real Deployment

1. **No local Railway CLI / `railway` npm package / linked project:** `.railway/railway.ts` could not be run through `railway config plan` or `tsc` against `railway/iac` types in this phase.
2. **Untested cloud runtime:** WireGuard private DNS (`*.railway.internal`), IPv6 connectivity, Railway `PORT` injection, `healthcheck.railway.app` probes, proxied `Host`/`Origin` matching for `isSafeSameOriginRequest()`, and actual metered CPU/RAM cost remain unverified until deployed.
3. **Uncommitted local workspace:** Railway deploys from the pushed GitHub branch.
4. **Single-instance in-memory state:** Assistant conversations and rate-limit buckets reset on restart/redeploy (`replicas: 1`).
5. **Gemini quota:** Billed key recommended for judging day to avoid free-tier `429` limits.
6. **Minor non-blocking cleanup notes:** Unused `cors` dependency in `services/commerce-api/package.json`; no `"typecheck"` npm script in `services/commerce-api/package.json`.
