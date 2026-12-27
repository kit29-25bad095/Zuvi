# Zuvi — Phase 6.8.2 Deployment Compatibility Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Audit Date:** 2026-12-27  
**Scope:** Production runtime compatibility, reverse-proxy IP handling, session/cookie security, multi-instance limitations, and full clean build verification. No UI redesign, no Neon data modifications, no weakening of OAE/auth/MCP rules, no Git operations.

---

## 1. Exact Production Build & Startup Commands

### Build Sequence (Clean Monorepo Build)
```bash
npm run build -w @zuvi/database
npm run build -w @zuvi/order-assurance
npm run build -w @zuvi/commerce-api
npm run build -w @zuvi/mcp-server
npm run build -w @zuvi/genie-web
```

### Exact Production Startup Commands (Zero `tsx` Dependency)
| Service | Exact Command | Default Port |
|---|---|---|
| **Commerce API** | `node services/commerce-api/dist/index.js` | `4000` (`PORT`) |
| **MCP Server** | `node services/mcp-server/dist/index.js` | `4100` (`MCP_PORT`) |
| **Genie Web** | `npm run start -w @zuvi/genie-web` (`next start -p 3000`) | `3000` |

> *Note:* On networks with flaky IPv6 routes to Google APIs, optionally set `NODE_OPTIONS=--dns-result-order=ipv4first` for Genie Web.

---

## 2. Build & Runtime Compatibility Findings

### Root Cause Resolved (`@zuvi/database` & `@zuvi/order-assurance`)
- **Previously:** Both workspace packages exported `./src/index.ts` directly with `"noEmit": true`, causing `node services/commerce-api/dist/index.js` to fail with `ERR_MODULE_NOT_FOUND` on `packages/database/src/client.js`.
- **Fix applied:**
  - Added `packages/database/tsconfig.build.json` (excludes `src/seed/**`) and updated `packages/database/package.json` with `"build": "tsc -p tsconfig.build.json"`, `"typecheck": "tsc --noEmit"`, `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"`, and conditional `"exports"` targeting `./dist/index.js`.
  - Added `packages/order-assurance/tsconfig.build.json` (excludes `src/tests/**`) and updated `packages/order-assurance/package.json` identically.
- **Verified runtime dependencies:** All runtime dependencies for Commerce API (`@neondatabase/serverless`, `drizzle-orm`, `bcryptjs`, `express`, `zod`, `dotenv`), MCP Server (`@modelcontextprotocol/server`, `express`, `zod`, `dotenv`), and Genie Web (`next`, `react`, `react-dom`, `@google/genai`, `lucide-react`, `server-only`, `zod`) are declared in `dependencies` (not `devDependencies`). Note: `cors` remains in `services/commerce-api/package.json` as an unused dependency since Phase 6.8.1 replaced it with `createStrictCorsMiddleware()`; safe to remove later.
- **Clean build verification:** All 4 Node backend workspaces compiled cleanly (`db=0`, `oae=0`, `api=0`, `mcp=0`).
- **Live plain-`node` production probe (`phase682-prod-probe.ts`, NO `tsx`):**
  - `PROBE1_FAILFAST_EXIT=1` (exits immediately when `AUTH_TOKEN_SECRET` missing in `NODE_ENV=production`)
  - `PROBE2_PLAIN_NODE_BOOT=OK (no tsx)`
  - `PROBE3_HEALTH_AND_HEADERS=200 OK` (`nosniff`, `DENY`, no `X-Powered-By`)
  - `PROBE4_CORS_DENY=403 OK` (`https://evil.example.com` denied)
  - `PROBE5_CORS_ALLOW_PREFLIGHT=204 OK` (`https://zuvi.example.com` reflected with credentials)
  - `PROBE6_EVAL_DISABLED_IN_PROD=403 OK` (`EVAL_ENDPOINT_DISABLED`)

*(Pre-existing note: Google Fonts `DM Sans` and `Fraunces` in `next/font` require outbound internet access during `next build` on a clean `.next/` directory.)*

---

## 3. Reverse Proxy & Rate Limiting Configuration

- **Added explicit `parseTrustProxy()`** in `services/commerce-api/src/config/security.ts`, applied via `app.set("trust proxy", securityConfig.trustProxy)` in `index.ts`.
- **Default (`TRUST_PROXY` unset / `false` / `0`):** Express does **NOT** trust forwarded headers; `getSafeClientIp()` uses `req.socket.remoteAddress`, ignoring spoofed `X-Forwarded-For` headers (verified in Test 5 & Test 8).
- **Unsafe value rejected:** `TRUST_PROXY=true` throws a startup error because it trusts arbitrary client-supplied `X-Forwarded-For` headers.
- **Supported explicit values for hosting behind reverse proxies:**
  - Single proxy (Render, Railway, Fly.io, Nginx, Caddy): `TRUST_PROXY=1`
  - Two-hop proxy (CDN + platform LB): `TRUST_PROXY=2`
  - Named Express presets: `loopback`, `linklocal`, `uniquelocal`
- **Verified behavior:**
  - Spoofed `X-Forwarded-For` (`1.1.1.1`, `2.2.2.2`, `3.3.3.3`) from the same socket IP shares a single bucket and triggers HTTP `429 RATE_LIMITED` + `Retry-After` (Test 5).
  - Authenticated users receive separate `user:<id>` buckets regardless of shared NAT/proxy IP (Test 5).
  - When `trust proxy` is explicitly `1`, `getSafeClientIp()` uses Express-computed `req.ip` strictly bounded by that hop count (Test 8).

---

## 4. Session, Cookie & HTTPS Verification

- **Cookie attributes (`apps/genie-web/src/lib/session.ts`):**
  - Name: `zuvi_session`
  - `httpOnly: true` (inaccessible to browser JS)
  - `sameSite: "lax"` (paired with `assertSameOrigin()` CSRF protection on all mutations)
  - `secure: process.env.NODE_ENV === "production"` (TLS-only in production)
  - `maxAge: 86400` (24 hours, matching JWT `DEFAULT_TOKEN_TTL_SECONDS`)
- **Persistent secret stability verified (Test 9):**
  - Tokens signed with a persistent `AUTH_TOKEN_SECRET` verify consistently across calls and fail cryptographically (`Invalid token signature`) when verified against a different secret.
  - Commerce API fails fast at startup (`exit 1`) in production if `AUTH_TOKEN_SECRET` is missing, `< 32 chars`, or a weak placeholder.
- **HTTPS termination note:** Behind reverse proxies that terminate TLS, ensure the hosting platform forwards requests over HTTPS between browser and proxy and keeps `NODE_ENV=production` on both Genie Web and Commerce API.

---

## 5. Multi-Instance Scaling Limitations

Because no Redis or shared session store is required for the current single-instance deployment, **two in-memory stores remain documented limitations**:

| Component | File | Multi-Instance Consequence | Recommended Shared Store |
|---|---|---|---|
| **Commerce API rate limiter** | `services/commerce-api/src/middleware/rate-limit.middleware.ts` | Each replica maintains its own counter — effective limit scales by `N × limit`, and restarts clear counters. | Redis (`ioredis` sliding window / token bucket) or edge WAF/API Gateway rate limiting |
| **Assistant conversation store & chat limiter** | `apps/genie-web/src/lib/assistant/session-store.ts` | Users routed to a different replica lose conversation history; restarts clear history; chat rate limit is per-instance. | Redis for ephemeral TTL history + limiter, or a dedicated PostgreSQL `assistant_conversations` table (with explicit schema approval) |

*Neither Redis nor new DB tables were added during this phase.*

---

## 6. Exact Verification & Test Results

- **Full regression suite:** **`151 / 151` passed** (exit `0`):
  - `phase681-p0-security`: **9/9** *(includes new Tests 8 & 9 for `TRUST_PROXY` + persistent secret binding)*
  - OAE: `engine` (`8/8`), `validators` (`26/26`)
  - MCP client/integration: `commerce-api-client` (`21/21`), `mcp-server-client-integration` (`5/5`)
  - MCP tools: `discovery` (`8/8`), `cart` (`9/9`), `order` (`11/11`), `tracking` (`13/13`)
  - Genie Web: `commerce-bff-security` (`11/11`), `phase63` (`7/7`), `phase64` (`4/4`), `phase65` (`5/5`), `phase66` (`4/4`), `phase67` (`10/10`)
- **Diff check:** `git diff --check` exit `0`.
- **Workspace builds:** `db=0`, `oae=0`, `api=0`, `mcp=0`, `genie-web` verified via clean rebuild (see command output).
- **Live plain-`node` production probe:** **6/6 probes passed** (`PROBE1`–`PROBE6`).
- **Client bundle secret scan (`.next/static`):** Verified clean (`0` leaks).

---

## 7. Final Deployment Readiness Status

**Status: `READY FOR SINGLE-INSTANCE STAGING / CLOUD DEPLOYMENT (NOT YET DEPLOYED)`**

- All build/runtime compatibility blockers (`@zuvi/database`, `@zuvi/order-assurance` raw `.ts` exports, plain `node dist/index.js` startup) are **resolved and verified**.
- All 4 P0 security controls and `TRUST_PROXY` hardening are **resolved and verified**.
- **Public cloud deployment has NOT been executed yet** — final sign-off requires deploying with real platform secrets (`DATABASE_URL`, `AUTH_TOKEN_SECRET`, `ALLOWED_ORIGINS`, `TRUST_PROXY=1`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`, `COMMERCE_API_URL`, `MCP_SERVER_URL`, `GEMINI_API_KEY`) and verifying live HTTPS + `Secure` cookies + CORS on the target domain.
- No Git stage, commit, or push occurred.
