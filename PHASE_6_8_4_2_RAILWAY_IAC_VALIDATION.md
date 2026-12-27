# Zuvi — Phase 6.8.4.2 Final Railway IaC Validation

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Date:** 2026-12-27  
**Mode:** Validation & correction only (no Railway account created, no project linked, no `railway config apply`, no deployment, no Neon changes, no secret exposure, no Git commits/pushes).

---

## 1. Official Railway SDK & CLI Versions Verified

- **TypeScript IaC SDK (`railway`):** `3.26.0` (exports `./iac` → `./dist/iac/index.d.ts`, `./dist/iac/index.js`)
- **Official Railway CLI (`@railway/cli`):** `5.91.2` (latest published; `railway@3.26.0` requires CLI `>= 5.42.1` for `railway config plan` / `apply`)
- **Validation Isolation:** `railway@3.26.0` was installed strictly into an isolated scratch folder outside the repository so Zuvi's `package.json` and `package-lock.json` were **not** modified.

---

## 2. Exact IaC Corrections Applied to `.railway/railway.ts`

By inspecting the actual `railway@3.26.0` `.d.ts` declarations (`BuildConfig`, `DeployConfig`, `ServiceSource`, `ProjectVariables`), the following real gaps from Phase 6.8.4.1 were fixed in [`.railway/railway.ts`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/.railway/railway.ts):

1. **Added explicit `build.builder: "RAILPACK"`** on all three services (`commerce-api`, `mcp-server`, `genie-web`).
2. **Added explicit `source.rootDirectory: "/"`** on all three services so monorepo workspace resolution stays anchored at the repository root.
3. **Added `deploy` policy block** on all three services (previously missing from Phase 6.8.4.1!):
   - `region: "asia-southeast1-eqsg3a"` (Singapore, co-located with Neon `ap-southeast-1`)
   - `restartPolicyType: "ON_FAILURE"`
   - `restartPolicyMaxRetries: 5`
4. **Added explicit project variable ownership:** `variables: { managed: true, ignore: ["RAILWAY_*"] }` so Railway-injected platform variables are ignored while Zuvi variables remain strictly managed and preserved secrets are never wiped.
5. **Upgraded cross-service references** inside `mcp-server` and `genie-web` to typed `railway/iac` references (`commerceApi.env.RAILWAY_PRIVATE_DOMAIN`, `commerceApi.env.PORT`, `mcpServer.env.RAILWAY_PRIVATE_DOMAIN`, `mcpServer.env.PORT`), which serialize to exact Railway `${{...}}` reference strings. *(Kept `commerce-api`'s `ALLOWED_ORIGINS` and `mcp-server`'s `MCP_ALLOWED_ORIGINS` as literal `${{genie-web.*}}` expressions to avoid JS declaration-order cycles.)*

---

## 3. Exact IaC Validation Commands & Results

| Check | Command / Method | Result |
|---|---|---|
| **Strict TypeScript check vs. real `railway@3.26.0` types** | `npx tsc --noEmit -p scratch/railway-iac-check/tsconfig.json` (maps `"railway/iac"` → `node_modules/railway/dist/iac/index.d.ts`, `strict: true`) | **PASS (`exit 0`, 0 errors)** |
| **Runtime SDK evaluation + `validateGraph()`** | `node scratch/railway-iac-check/validate.mjs` (runs `createRailwayContext({ command: "plan", environment: "production" })` → `defineRailway` → `validateGraph`) | **PASS (`exit 0`, `RAILWAY_SDK_GRAPH_VALIDATION_OK: 0 errors, resources = 3`)** |
| **Legacy config removal check** | Confirmed zero `railway.json` / `railway.toml` files remain in repo | **PASS** |
| **`railway config plan` (CLI remote diff)** | Not installed globally & requires linked Railway project (`railway link`) | **NOT RUN (Deployment-stage requirement — not claimed as passed)** |

---

## 4. Service-by-Service Configuration Review (Verified Normalized Graph)

| Field | `commerce-api` | `mcp-server` | `genie-web` |
|---|---|---|---|
| **Graph address** | `service.commerce-api` | `service.mcp-server` | `service.genie-web` |
| **Kind / Source** | `github` · `kit29-25bad095/Zuvi` (`main`, root `/`) | `github` · `kit29-25bad095/Zuvi` (`main`, root `/`) | `github` · `kit29-25bad095/Zuvi` (`main`, root `/`) |
| **Builder** | `RAILPACK` | `RAILPACK` | `RAILPACK` |
| **Build command** | `npm ci --include=dev && npm run build -w @zuvi/database && npm run build -w @zuvi/order-assurance && npm run build -w @zuvi/commerce-api` | `npm ci --include=dev && npm run build -w @zuvi/mcp-server` | `npm ci --include=dev && npm run build -w @zuvi/genie-web` |
| **Watch patterns** | `package.json`, `package-lock.json`, `packages/database/**`, `packages/order-assurance/**`, `services/commerce-api/**` | `package.json`, `package-lock.json`, `services/mcp-server/**` | `package.json`, `package-lock.json`, `apps/genie-web/**` |
| **Start command** | `node services/commerce-api/dist/index.js` | `node services/mcp-server/dist/index.js` | `npm run start -w @zuvi/genie-web` |
| **Healthcheck** | `/health` (timeout `60s`) | `/health` (timeout `60s`) | `/api/health` (timeout `60s`) |
| **Replicas** | `1` | `1` | `1` |
| **Region** | `asia-southeast1-eqsg3a` | `asia-southeast1-eqsg3a` | `asia-southeast1-eqsg3a` |
| **Restart policy** | `ON_FAILURE` (max retries `5`) | `ON_FAILURE` (max retries `5`) | `ON_FAILURE` (max retries `5`) |
| **Public domain** | None (private only) | None (private only) | Generated `*.up.railway.app` (manual dashboard step) |

- **Shared-package rebuild check:** Verified `commerce-api` is the only service depending on `@zuvi/database` and `@zuvi/order-assurance`, and both paths are in its `watchPatterns`. Neither `mcp-server` nor `genie-web` imports workspace packages.

---

## 5. Critical `PORT` Consistency Findings

| Service | Configured `PORT` | Code Behavior | Bind Interface (Prod) | Healthcheck Port | Private Consumer URL |
|---|---:|---|---|---|---|
| **`commerce-api`** | `"4000"` | `Number(process.env.PORT) \|\| 4000` | All interfaces (`app.listen(PORT)`) | `PORT` (`4000`) | `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` |
| **`mcp-server`** | `"4100"` | `resolveMcpPort(MCP_PORT, PORT)` → falls back to `PORT` (`4100`) when `MCP_PORT` is unset; **fails fast** if both are set and differ | All interfaces (`mcpHost = undefined` in prod) | `PORT` (`4100`) | `http://${{mcp-server.RAILWAY_PRIVATE_DOMAIN}}:${{mcp-server.PORT}}/mcp` |
| **`genie-web`** | `"3000"` | `next start` (no hardcoded `-p`) reads `PORT` | All interfaces | `PORT` (`3000`) | Public HTTPS only |

- **Why `MCP_PORT` is intentionally omitted in `.railway/railway.ts`:** With `PORT: "4100"` as the single source of truth, `resolveMcpPort()` listens on `4100`, Railway's health check probes `4100`, and `genie-web`'s `MCP_SERVER_URL` targets `4100/mcp`. If an operator later changes `PORT` in Railway without setting `MCP_PORT`, all three stay synchronized automatically; if an operator sets a conflicting `MCP_PORT`, `mcp-server` fails fast rather than splitting ports.

---

## 6. Private Networking Reference Verification

Exact normalized reference values produced by `railway@3.26.0`:

- **`genie-web.COMMERCE_API_URL`:** `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` *(private WireGuard `http://`, matches `commerce-api` name and port)*
- **`genie-web.MCP_SERVER_URL`:** `http://${{mcp-server.RAILWAY_PRIVATE_DOMAIN}}:${{mcp-server.PORT}}/mcp` *(private WireGuard `http://`, includes `/mcp`)*
- **`mcp-server.COMMERCE_API_URL`:** `http://${{commerce-api.RAILWAY_PRIVATE_DOMAIN}}:${{commerce-api.PORT}}` *(private WireGuard `http://`)*
- **`commerce-api.ALLOWED_ORIGINS`:** `https://${{genie-web.RAILWAY_PUBLIC_DOMAIN}}` *(exact HTTPS origin; no wildcard/path/trailing slash; fails closed if `genie-web` domain is not yet generated)*
- **`mcp-server.MCP_ALLOWED_HOSTS`:** `${{RAILWAY_PRIVATE_DOMAIN}}` *(plain hostname only; matches `parseHostnameEntry` and port-agnostic `validateHostHeader`)*
- **`mcp-server.MCP_ALLOWED_ORIGINS`:** `${{genie-web.RAILWAY_PRIVATE_DOMAIN}}` *(plain hostname only; server-to-server calls without `Origin` pass; unexpected browser origins return `403`)*
- **Zero backend public domains:** Neither `commerce-api` nor `mcp-server` declares `domains` or `networking.serviceDomains`.

---

## 7. Health Checks & Host Restrictions Verification

- **`commerce-api` `GET /health`:** Returns `200 { status: "ok", service: "Zuvi Commerce API", message: "Commerce API is running successfully" }`. Railway health check sends no `Origin` header, so `createStrictCorsMiddleware` allows it. Discloses no secrets or DB details.
- **`mcp-server` `GET /health`:** Returns `200 { status: "ok", service: "zuvi-mcp-server" }`. Mounted **before** `hostOriginValidation` (which only wraps `/mcp`), so Railway's `Host: healthcheck.railway.app` probe succeeds while `/mcp` stays strictly protected. Discloses no secrets or internal config.
- **`genie-web` `GET /api/health`:** Returns `200 { status: "ok", service: "genie-web" }` with `Cache-Control: no-store`. Verified `apps/genie-web/src/middleware.ts` only attaches security headers (`nosniff`, `DENY`, `strict-origin-when-cross-origin`) and never blocks or redirects `/api/health`. Discloses no secrets or internal URLs.

---

## 8. Variable Ownership & Secret Review

- **Project policy:** `variables: { managed: true, ignore: ["RAILWAY_*"] }` — Railway system variables are left untouched while Zuvi variables stay declarative.
- **Preserved secrets (never hardcoded, never overwritten by IaC):**
  - `commerce-api.DATABASE_URL` → `{ type: "preserve" }`
  - `commerce-api.AUTH_TOKEN_SECRET` → `{ type: "preserve" }` (required `>= 32` chars, fail-fast in production)
  - `genie-web.GEMINI_API_KEY` → `{ type: "preserve" }`
- **Eval endpoint:** `ENABLE_EVAL_TOKEN_API` is omitted → disabled by default in production (`403 EVAL_ENDPOINT_DISABLED`).
- **Browser bundle:** Zero `NEXT_PUBLIC_*` secrets; static scan confirmed `0` secret values leaked across 75 static files.

---

## 9. Test, Build & Security Results

- **Workspace typechecks (`exit 0`):** **5/5 passed** (`@zuvi/database`, `@zuvi/order-assurance`, `services/commerce-api`, `@zuvi/mcp-server`, `@zuvi/genie-web`)
- **Production builds:** **5/5 passed in Phase 6.8.4.1** (no application/package source files changed during Phase 6.8.4.2; only `.railway/railway.ts` and docs were updated)
- **Regression & config test suites (`exit 0`):** **15/15 suites passed (`157/157` tests)**
- **Client-bundle secret scan (`.next/static`, 75 files):** `STATIC_BUNDLE_CLEAN: 0 leaks across 75 static files`
- **`git diff --check`:** `exit 0` (LF/CRLF warnings only)

---

## 10. Remaining Cloud-Only Checks (Cannot Run Without Linking/Deploying)

1. **`railway config plan`** against a real linked Railway project (`railway link`) to validate remote state diff, GitHub App repository access, and plan/tier compatibility (e.g. `deploy.region` on Hobby plan).
2. **Real `*.railway.internal` WireGuard resolution** & IPv6 dual-stack connectivity between `genie-web`, `mcp-server`, and `commerce-api`.
3. **Real `RAILWAY_PUBLIC_DOMAIN` resolution order** when `genie-web`'s public domain is generated for `commerce-api`'s `ALLOWED_ORIGINS`.
4. **Live `healthcheck.railway.app` probes** & `ON_FAILURE` restart behavior.
5. **Live `zuvi_session` cookie (`Secure`, `HttpOnly`, `SameSite=Lax`) & CSRF `Origin`/`Host` matching** behind Railway's TLS edge proxy.
6. **Live billed Gemini quota & Railway metered usage** vs. the `~$5–$12/mo` estimate.

---

## 11. Final Readiness Verdict

**`PARTIALLY VALIDATED — SDK/TYPE & LOCAL VALIDATION PASSED; REMOTE railway config plan PENDING`**

- `.railway/railway.ts` is **fully validated against the official `railway@3.26.0` (`railway/iac`) TypeScript types and runtime graph evaluator (`0` errors, `3` resources)**.
- Full end-to-end IaC validation (`railway config plan`) and live cloud networking checks remain **unverified** until a Railway project is created, linked, and deployed.
