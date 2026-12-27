# Zuvi — Phase 6.8.3 Deployment Architecture & Hosting Decision

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Decision Date:** 2026-12-27  
**Mode:** Architecture & hosting evaluation only (no accounts created, no deployment performed, no code/UI/Neon/Git changes).

---

## 1. Executive Recommendation

**Recommended Architecture: Option B — Single-Provider Persistent Hosting on Railway (Singapore region `asia-southeast1-eqsg3a`), connecting to existing Neon PostgreSQL (`ap-southeast-1`, Singapore).**

### Why Railway Wins Specifically for Zuvi
1. **Protects Zuvi's in-memory assistant conversation store:** `apps/genie-web/src/lib/assistant/session-store.ts` and `rate-limit.middleware.ts` are in-memory single-instance stores. Hosting Genie Web on a serverless platform (e.g., Vercel Functions) would drop conversation history across stateless lambda invocations and cold starts. A persistent Node.js container on Railway preserves session conversations reliably with zero code changes.
2. **Co-located with Neon (`ap-southeast-1`, Singapore):** Placing all 3 services in Railway's Singapore region (`asia-southeast1-eqsg3a`) minimizes latency to Neon PostgreSQL and keeps `commerce-bff.ts` well under its `10s` timeout.
3. **Encrypted WireGuard private networking (free internal egress):** Genie Web → Commerce API, Genie Web → MCP Server, and MCP Server → Commerce API communicate over Railway's private DNS (`*.railway.internal`) without exposing internal traffic to the public internet.
4. **No demo-breaking cold starts & lowest reliable cost:** Railway offers a **30-day free trial (`$5` credit, no credit card)** and the **Hobby plan (`$5/mo` including `$5` usage credit)** with always-on persistent containers — avoiding Render Free's 15-minute spin-down (`30–60s` cold starts) and Vercel Pro's `$20/seat/mo` minimum.

---

## 2. Repository Runtime Verification Summary

| Service | Build Command | Production Start Command | Persistent Process Needed? |
|---|---|---|---|
| **Genie Web (Next.js 15 + BFF)** | `npm run build -w @zuvi/genie-web` | `npm run start -w @zuvi/genie-web` | **Yes** (preserves in-memory `session-store.ts`) |
| **Commerce API (Express + Drizzle)** | `npm run build -w @zuvi/database && npm run build -w @zuvi/order-assurance && npm run build -w @zuvi/commerce-api` | `node services/commerce-api/dist/index.js` | **Yes** (preserves in-memory rate limiter & warm pool) |
| **MCP Server (Streamable HTTP)** | `npm run build -w @zuvi/mcp-server` | `node services/mcp-server/dist/index.js` | **Yes** (stateless per-request HTTP listener) |
| **Neon PostgreSQL** | Existing managed DB (`ap-southeast-1`) | Managed TLS endpoint | External managed service |
| **Google Gemini API** | External REST (`v1beta`, `gemini-3.5-flash-lite`) | Server-side outbound HTTPS | External managed API |

*All 5 workspace builds passed and `151/151` regression tests passed in Phase 6.8.2.*

---

## 3. Hosting Provider Comparison (Verified Official Terms)

| Provider | Best Fit | Pricing / Free Tier | Singapore Region | Cold Starts / Sleep | Persistent Process | Private Networking |
|---|---|---|---|---|---|---|
| **Railway** (`railway.com`) | **All 3 services** | **30-day trial (`$5` credit, no card)**; **Hobby `$5/mo`** (incl. `$5` usage credit, metered per-second); Free tier `$1–$5` credit (sleeps on idle) | **Yes** (`asia-southeast1-eqsg3a`) | **No sleep on Hobby** (Free tier sleeps on idle) | **Yes** (Docker/Nixpacks/Railpack) | **Yes** (WireGuard mesh, free internal DNS egress) |
| **Render** (`render.com`) | Commerce API / MCP | **Free web tier:** 750 hrs/mo, 512 MB RAM (**spins down after 15 min idle**); **Starter `$7/mo` per service** (always-on) | **Yes** (Singapore) | **Yes on Free** (`30–60s` wake delay); **No on Starter** | **Yes** | Yes (private network on paid services) |
| **Vercel** (`vercel.com`) | Next.js frontend only | **Hobby `$0`** (strictly **non-commercial**; pauses on limit); **Pro `$20/seat/mo`** (incl. `$20` credit, 1 TB bandwidth) | Edge + configurable serverless regions | Serverless cold starts (breaks in-memory `session-store`) | **No** (serverless functions only — cannot host MCP/Commerce API) | No built-in private mesh to external Node backends |
| **Fly.io** (`fly.io`) | Low-cost containers | Pay-as-you-go: `shared-cpu-1x` 256 MB ≈ `$2.19/mo`, `shared-cpu-2x` 512 MB ≈ `$4.39/mo`, `4x` 1 GB ≈ `$8.78/mo` (+ `$0.04/GB` APAC egress, `$0.15/GB-mo` volumes) | **Yes** (`sin`) | Configurable (always-on allowed) | **Yes** (Firecracker VMs) | Yes (`6PN` private IPv6 WireGuard mesh) |

---

## 4. Architecture Comparison

| Dimension | A. Separate (Vercel + Render) | B. Single Provider (Railway) *(Recommended)* | C. Hybrid (Vercel + Fly.io) |
|---|---|---|---|
| **Monthly cost (always-on)** | `$0` Vercel Hobby *(non-commercial only)* + `$14/mo` Render (2× Starter) = **`$14/mo`** *(or `$34/mo` w/ Vercel Pro)* | **`$5/mo` base** (+ usage overage if >`$5` credit; typically **`~$5–$12/mo`** metered for 3 small Node services) | `$0` Vercel Hobby + `~$6.58–$8.78/mo` Fly.io (`2×`–`3×` small machines + egress) |
| **Competition demo cost** | `$0` only if spinning down (risky 30–60s lag!) | **`$0` for 30-day trial** (`$5` credit, no card) | Metered from day 1 |
| **In-memory `session-store` intact?** | **No** (Vercel serverless drops state) | **Yes** (persistent Next.js container) | **No** (Vercel serverless drops state) |
| **Private networking** | Public HTTPS hops (needs CORS + public endpoints) | **Yes** (WireGuard `*.railway.internal`, free) | Public HTTPS between Vercel → Fly.io |
| **Cold starts** | Risk on Render Free / Vercel serverless | **None on Hobby** | None when `auto_stop_machines = false` |
| **Deployment complexity** | Medium (2 dashboards, 2 secret sets) | **Low** (1 project, 1 region, 1 dashboard) | High (Vercel + Fly CLI + `fly.toml` × 2) |
| **Neon `ap-southeast-1` latency** | Low (Singapore) | **Lowest** (Singapore co-located) | Low (Singapore `sin`) |
| **Competition demo reliability** | Good (paid) / Risky (free) | **Highest** | Good (paid) |

> **Cost Honesty Note:** Exact Railway monthly total depends on live idle RAM/CPU consumption under Railway's per-second usage pricing; verify actual usage during the 30-day trial before committing past `$5/mo`.

---

## 5. Service Deployment Diagram

```text
                    HTTPS (TLS terminated by Railway edge)
                                    │
                                    ▼
   ┌────────────────────────────────────────────────────────────────┐
   │             Railway Project (Singapore: asia-southeast1)       │
   │                                                                │
   │   ┌──────────────────────────────────────────────────────┐     │
   │   │  genie-web  (PUBLIC HTTPS DOMAIN)                    │     │
   │   │  Next.js 15 + BFF + Gemini Orchestrator              │     │
   │   │  Port: $PORT  |  Cookie: HttpOnly, SameSite=Lax,     │     │
   │   │                   Secure (NODE_ENV=production)       │     │
   │   └───────────┬───────────────────────┬──────────────────┘     │
   │               │ WireGuard private DNS │                        │
   │               │ (http://*.internal)   │                        │
   │               ▼                       ▼                        │
   │   ┌───────────────────────┐   ┌────────────────────────┐       │
   │   │  commerce-api         │◄──┤  mcp-server            │       │
   │   │  (PRIVATE recommended;│   │  (PRIVATE or optional  │       │
   │   │   public only if      │   │   public /mcp if used  │       │
   │   │   external API req'd) │   │   by external MCP      │       │
   │   │  TRUST_PROXY=1        │   │   clients)             │       │
   │   │  /api/eval disabled   │   │  MCP_ALLOWED_HOSTS /   │       │
   │   └───────────┬───────────┘   │  ORIGINS configured    │       │
   └───────────────┼───────────────┴────────────────────────┴───────┘
                   │ TLS (pooled PostgreSQL)          ▲
                   ▼                                  │ HTTPS (outbound)
        ┌─────────────────────┐             ┌─────────────────────┐
        │ Neon PostgreSQL     │             │ Google Gemini API   │
        │ ap-southeast-1 (SG) │             │ v1beta              │
        └─────────────────────┘             │ gemini-3.5-flash-   │
                                            │ lite                │
                                            └─────────────────────┘
```

---

## 6. Domain & HTTPS Plan
- **Default competition URL:** Railway auto-provisions free TLS `https://<service>.up.railway.app` for `genie-web` (sufficient for judging/demoing immediately with valid HTTPS so `Secure` cookies work).
- **Optional custom domain:** Point a CNAME (e.g., `zuvi.<your-domain>`) to Railway's target; Railway issues and renews Let's Encrypt TLS certificates automatically.
- **No public domain needed** on `commerce-api` if all browser traffic stays routed through Genie Web's BFF (`commerce-bff.ts`). Keep `mcp-server` private too unless you intentionally demo an external MCP client (like MCP Inspector), in which case enable its public HTTPS domain with strict `MCP_ALLOWED_HOSTS` / `MCP_ALLOWED_ORIGINS`.

---

## 7. Environment Variable Placement by Service (NAMES ONLY — NO VALUES)

| Variable Name | `genie-web` | `commerce-api` | `mcp-server` | Notes |
|---|:---:|:---:|:---:|---|
| `NODE_ENV` | `production` | `production` | `production` | Enables `Secure` cookies, strict CORS, fail-fast checks |
| `DATABASE_URL` | — | **Required** | — | Neon pooled TLS connection string (server-only) |
| `AUTH_TOKEN_SECRET` | — | **Required** | — | `>= 32 chars` cryptographically random CSPRNG string |
| `ALLOWED_ORIGINS` | — | **Required** | — | Exact `https://` Genie Web origin (no wildcard/paths) |
| `TRUST_PROXY` | — | **`1`** | — | Required behind Railway's single reverse proxy (never `true`) |
| `ENABLE_EVAL_TOKEN_API` | — | *(omit)* | — | Disabled by default in production (`403`) |
| `EVAL_TOKEN_API_KEY` | — | *(only if eval enabled)* | — | `>= 24 chars` if eval API is temporarily enabled |
| `COMMERCE_API_URL` | **Required** | — | **Required** | Private URL: `http://commerce-api.railway.internal:4000` |
| `MCP_SERVER_URL` | **Required** | — | — | Private URL: `http://mcp-server.railway.internal:4100/mcp` |
| `MCP_PORT` / `MCP_HOST` | — | — | Optional | Bind `::` or `0.0.0.0` (Railway private IPv6/IPv4 mesh) |
| `MCP_ALLOWED_HOSTS` | — | — | **Required** | Plain hostname(s): `mcp-server.railway.internal` (+ public host if enabled) |
| `MCP_ALLOWED_ORIGINS` | — | — | **Required** | Plain hostname(s) matching trusted callers |
| `GEMINI_API_KEY` | **Required** | — | — | Server-only — **never** `NEXT_PUBLIC_` |
| `GEMINI_MODEL` | Optional | — | — | Defaults to `gemini-3.5-flash-lite` |

---

## 8. Service-to-Service Communication Plan
- **Browser → Genie Web:** Public HTTPS only; carries `HttpOnly`, `SameSite=Lax`, `Secure` cookie (`zuvi_session`); CSRF enforced by `assertSameOrigin()`.
- **Genie Web BFF → Commerce API:** Over Railway private WireGuard network (`COMMERCE_API_URL`), forwarding `Authorization: Bearer <token>` extracted server-side from cookie.
- **Genie Web Orchestrator → MCP Server:** Over Railway private WireGuard network (`MCP_SERVER_URL`), forwarding `Authorization: Bearer <token>` only on authenticated tools (`add_to_cart`, `view_cart`, `preview_order`, `track_order`).
- **MCP Server → Commerce API:** Over Railway private WireGuard network (`COMMERCE_API_URL`), stateless per-request `CommerceApiClient`, zero shared token state.
- **Note on `MCP_HOST`:** Confirm the compiled MCP server listens on dual-stack/private interface (`::` or `0.0.0.0`) inside the Railway container so `*.railway.internal` resolves cleanly (in local dev it defaults to `127.0.0.1`).

---

## 9. Deployment Order
1. **Commit/push verified codebase** (when you explicitly approve Git operations — not done in this phase).
2. **Create Railway project** in region `asia-southeast1` (Singapore).
3. **Deploy `commerce-api` first** → configure env vars (`DATABASE_URL`, `AUTH_TOKEN_SECRET`, `ALLOWED_ORIGINS`, `TRUST_PROXY=1`) → verify `/health` responds `200 OK` and `/api/eval/token` returns `403`.
4. **Deploy `mcp-server` second** → configure `COMMERCE_API_URL`, `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS` → verify `/health` returns `200 OK`.
5. **Deploy `genie-web` third** → configure `COMMERCE_API_URL`, `MCP_SERVER_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL` → verify public HTTPS loads `/`, `/restaurants` (live Neon data), `/assistant` (`GEMINI READY`).
6. **Run post-deploy smoke test** (signup, restaurant discovery, cart, OAP preview, `place_order` refusal, simulated tracking, cleanup synthetic test user).

---

## 10. Risks & Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Gemini free-tier daily quota (`429`) during judging | High | Enable a billed Gemini API key or keep `gemini-3.5-flash-lite` as primary (high speed + separate quota) |
| Trial/credit exhaustion on Railway | Medium | Monitor usage dashboard; set spending cap / Hobby `$5/mo` plan before judging day |
| In-memory session/rate-limit reset on redeploy | Low | Avoid redeploying mid-demo; migrate to Redis if scaling past 1 replica |
| Railway IPv6 internal DNS vs `MCP_HOST` bind | Medium | Explicitly set `MCP_HOST=::` (or leave unset in `NODE_ENV=production` — `env.ts` already omits `127.0.0.1` bind when `NODE_ENV=production`!) |
| Unauthorized `/api/eval/token` exposure | High | Keep `ENABLE_EVAL_TOKEN_API` unset (disabled by default in production) |
| Neon cold-start / transient network latency | Low | Co-locating in Singapore cuts RTT dramatically vs local hotspot |

---

## 11. Exact Setup Steps for Phase 6.8.4 (When Approved)
1. **Approve Git commit/push** of the verified Phase 6.2–6.8.2 workspace (after checking `.gitignore` excludes `.env`, `.env.local`, and `dist/`).
2. **Sign in to Railway** and create a new project pinned to **Singapore (`asia-southeast1-eqsg3a`)**.
3. **Add 3 services** from the same GitHub repository (`kit29-25bad095/Zuvi`):
   - `commerce-api`: Build `npm ci && npm run build -w @zuvi/database && npm run build -w @zuvi/order-assurance && npm run build -w @zuvi/commerce-api` · Start `node services/commerce-api/dist/index.js`
   - `mcp-server`: Build `npm ci && npm run build -w @zuvi/mcp-server` · Start `node services/mcp-server/dist/index.js`
   - `genie-web`: Build `npm ci && npm run build -w @zuvi/genie-web` · Start `npm run start -w @zuvi/genie-web`
4. **Generate a strong `AUTH_TOKEN_SECRET`** (`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`) and enter all env vars strictly inside Railway's Variables dashboard (never in Git).
5. **Generate public HTTPS domain** for `genie-web` only; keep `commerce-api` and `mcp-server` private on `*.railway.internal` (set `ALLOWED_ORIGINS` to `genie-web`'s exact `https://` URL).
6. **Verify health, cookies, CORS, OAP, and live Gemini** on the deployed URL, then clean up the synthetic smoke-test user.

---

**Awaiting your review and approval before beginning Phase 6.8.4 (actual deployment).**
