# Zuvi — Phase 6.8 Deployment & Performance Readiness

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)

---

## 1. Verification Environment Matrix

| Capability | Verified Locally | Verified Live Neon | Verified Live Gemini | Verified in Production | Not Tested |
|---|---|---|---|---|---|
| TypeScript monorepo (`4` workspaces) | ✅ (`0` errors) | — | — | ❌ | Cloud CI build |
| Next.js production build (`32/32` pages) | ✅ (exit `0`) | — | — | ❌ | Hosting platform runtime |
| Client bundle secret scan (`.next/static`) | ✅ (`0` leaks) | — | — | ❌ | CDN/edge headers |
| Unit, OAE, BFF & MCP suites (`142/142`) | ✅ (exit `0`) | — | — | — | Load/stress testing |
| Real catalogue (`120` restaurants / `3,000` dishes) | ✅ | ✅ | ✅ | ❌ | Multi-region latency |
| Auth, profiles, addresses & constraint ledger | ✅ | ✅ | — | ❌ | Persistent secret rotation |
| Cart, OAE, OAP, checkout & replay prevention | ✅ | ✅ | ✅ (`PASS`/`BLOCK`/`UNCERTAIN`) | ❌ | Payment gateway (out of scope) |
| Orders, tracking simulation & cancellation | ✅ | ✅ | ✅ (`track_order`, `cancel_order` refusal) | ❌ | Real courier/GPS dispatch |
| Live Gemini-to-MCP orchestration | ✅ | ✅ | ✅ (`gemini-3.5-flash-lite` + `gemini-3-flash-preview`) | ❌ | Paid-tier concurrency/quota |
| Public HTTPS deployment & TLS cookies | — | — | — | ❌ | **Not deployed yet** |

> **Honest Readiness Statement:** Zuvi is **locally production-build verified and competition-demo ready**, **NOT** yet deployed or load-tested in a public cloud production environment.

---

## 2. Required Production Environment Variables (Names Only)

| Service | Variable | Required in Production | Notes |
|---|---|---|---|
| Root / Commerce API / DB | `DATABASE_URL` | **Yes** | Neon PostgreSQL pooled TLS connection string |
| Commerce API | `AUTH_TOKEN_SECRET` | **Yes (`>= 32 chars`)** | Validated at startup; rejects missing/short/placeholder values in production |
| Commerce API | `ALLOWED_ORIGINS` | **Yes** | Comma-separated explicit `https://` bare origins (no wildcards/paths); defaults to localhost only in dev |
| Commerce API | `ENABLE_EVAL_TOKEN_API` | Optional (`false` default in prod) | Explicitly enables `/api/eval/token` when set to `true` |
| Commerce API | `EVAL_TOKEN_API_KEY` | Required if eval API enabled in prod (`>= 24 chars`) | Verified via `timingSafeEqual` against `x-eval-api-key` header |
| Commerce API | `PORT` | Optional | Default `4000` |
| MCP Server | `MCP_PORT` / `MCP_HOST` | Optional | Default `4100` / `127.0.0.1` |
| MCP Server | `COMMERCE_API_URL` | **Yes** | Clean `http(s)` origin, no credentials/query/hash |
| MCP Server | `MCP_ALLOWED_HOSTS` | **Yes** | Explicit comma-separated plain hostnames (no wildcards) |
| MCP Server | `MCP_ALLOWED_ORIGINS` | **Yes** | Explicit comma-separated plain hostnames (no wildcards) |
| Genie Web | `COMMERCE_API_URL` | **Yes** | Server-only BFF upstream |
| Genie Web | `MCP_SERVER_URL` | **Yes** | Server-only Streamable HTTP `/mcp` endpoint |
| Genie Web | `GEMINI_API_KEY` | **Yes** | Server-only (never `NEXT_PUBLIC_*`) |
| Genie Web | `GEMINI_MODEL` | Optional | Defaults to `gemini-3.5-flash-lite` (`v1beta`) |

---

## 3. Observed Performance Characteristics
- **Next.js build:** Compiled in `13.5s`, shared First Load JS `103 kB`, `/assistant` `9.72 kB` (`121 kB` total), `32/32` static pages.
- **Discovery API latency (warm Neon):** `~175–330ms` (`S02`, `S03`).
- **Checkout / preview / confirm latency (warm Neon):** `~890–3,845ms` (`S01`, `S06`, `S07`).
- **Gemini `gemini-3.5-flash-lite` latency:** `559ms` bare ping; `~1.5–4.5s` end-to-end tool round-trip.
- **Observed local bottleneck:** Mobile hotspot occasionally introduced `>10s` Neon cold-connect latency, triggering `commerce-bff.ts`'s `10_000ms` `UPSTREAM_TIMEOUT`. Using `NODE_OPTIONS="--dns-result-order=ipv4first"` eliminated IPv6 connect stalls to Google APIs.
- **MCP dev note:** `npm run dev -w @zuvi/mcp-server` (`tsx watch`) stalled on Windows in this workspace; always run the compiled build (`npm run build -w @zuvi/mcp-server && node services/mcp-server/dist/index.js`).
- **Commerce API runtime note (pre-existing):** `@zuvi/database` exports raw `.ts` sources, so `node services/commerce-api/dist/index.js` hits `ERR_MODULE_NOT_FOUND` on `packages/database/src/client.js`; run Commerce API via `node --import tsx services/commerce-api/src/index.ts` (or compile workspace packages before plain `node` execution in production).

---

## 4. Pre-Deployment Checklist
1. Set `DATABASE_URL`, `AUTH_TOKEN_SECRET` (`>= 32 chars`), `ALLOWED_ORIGINS` (explicit `https://` origins), `MCP_ALLOWED_HOSTS`, `MCP_ALLOWED_ORIGINS`, `COMMERCE_API_URL`, `MCP_SERVER_URL`, `GEMINI_API_KEY`, and optionally `GEMINI_MODEL` in your hosting platform's secret manager.
2. Leave `ENABLE_EVAL_TOKEN_API` unset (disabled by default in production); if ever temporarily enabled for remote evals, require a strong `EVAL_TOKEN_API_KEY` (`>= 24 chars`).
3. Migrate in-memory assistant `session-store.ts` and Commerce API `rate-limit.middleware.ts` to Redis/PostgreSQL before multi-instance horizontal scaling.
4. Use a billed Gemini API tier to avoid free-tier daily quota caps (`429`) during live judging or traffic spikes.
5. Verify HTTPS end-to-end so `zuvi_session` sets `Secure` cleanly, and confirm `cors` + startup fail-fast validation on the deployed host.

*Phase 6.8.1 code hardening status: **all 4 P0 findings resolved in code** (`149/149` unit/OAE/BFF/MCP/P0 tests passing). Public cloud production deployment itself remains **not yet executed/verified**.*
