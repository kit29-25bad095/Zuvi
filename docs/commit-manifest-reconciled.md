# Zuvi — Phase 6.8.5.4 Final Git Release Manifest

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Repository:** `kit29-25bad095/Zuvi` · **Target Branch:** `main` · **Base Commit:** `16964f5`  
**Date:** 2026-12-27  
**Mode:** Reconciliation ONLY — **0** staged changes, **0** deleted files, **0** Git mutations, **0** application source edits.

---

## 1. Reconciliation Summary

- **Total working-tree entries captured:** **195** from live `git status --porcelain=v1 -uall` (**12** modified `M`, **183** untracked `??`, **0** deleted `D`) + **1** this manifest file = **196 total entries**
- **Included across Commits 1–7:** **184** files (each mapped **exactly once**, **0** duplicates, **0** unclassified)
- **Excluded (kept local):** **12** files (approved screenshot decisions + `apps/genie-web/next-env.d.ts`)
- **Staged changes:** **0** (`git diff --cached --name-only` empty)
- **Forbidden files check:** **0** `.env`, `.env.local`, `node_modules/`, `.next/`, `dist/`, or `*.tsbuildinfo` files included
- **`git diff --check`:** **PASS (`exit 0`, LF/CRLF warnings only)**

### Changes Reconciled From Phase 6.8.5.1 → 6.8.5.4
- **Commit 2 (+1):** Added modified `services/commerce-api/package.json` (removed unused `cors`/`@types/cors`, added `typecheck` script).
- **Commit 4 (updated):** Contains polished `WelcomeHero.tsx`, `Sidebar.tsx`, `Navbar.tsx`, `middleware.ts`, `session-store.ts`, `AssistantMarkdown.tsx`, and re-synced `package-lock.json`.
- **Commit 7 (+4):** Added modified `README.md`, `PHASE_6_8_5_1_COMMIT_MANIFEST.md`, `PHASE_6_8_5_2_HUMAN_ENGINEERING_AUDIT.md`, `PHASE_6_8_5_3_RELEASE_POLISH.md`, and `PHASE_6_8_5_4_FINAL_RELEASE_MANIFEST.md`.
- **Excluded (confirmed):** `evidence/phase-6.4/` (3), `evidence/phase-6.3/` (4), `evidence/phase-6.2/` (4), `apps/genie-web/next-env.d.ts` (1) = **12 excluded files**.

### Group Counts

| Group | Count | Dependencies | Production? |
|---|---:|---|---|
| **Commit 1** — `build(packages): add dist builds and exports for database and order-assurance` | **4** | Existing `main` (`16964f5`) | Yes / Deploy |
| **Commit 2** — `feat(commerce-api): harden production security, CORS, rate limiting, and eval guard` | **10** | Commit 1 (`@zuvi/database` & `@zuvi/order-assurance` dist exports) | Yes / Deploy |
| **Commit 3** — `feat(mcp-server): add stateless Streamable HTTP MCP server with 8 ordering tools` | **20** | Commit 2 (Commerce API endpoints & auth/safety rules) | Yes / Deploy |
| **Commit 4** — `feat(genie-web): add Next.js 15 frontend, BFF, OAP UI, and Gemini assistant` | **117** | Commits 1–3 (all workspace `package.json` files exist before `package-lock.json`) | Yes / Deploy |
| **Commit 5** — `test(evals): add Phase 6.8 live benchmark suite` | **2** | Commits 2–4 | No (eval/docs) |
| **Commit 6** — `chore(deploy): add Railway IaC config and env template` | **2** | Commits 1–4 | Yes / Deploy |
| **Commit 7** — `docs: update README and add Phase 6.8 audit, deployment, and evidence docs` | **29** | Commits 1–6 | No (eval/docs) |
| **Excluded (keep local)** | **12** | — | No |
| **TOTAL** | **196** | — | **100% unique & reconciled** |

---

## 2. Verification Baseline (Latest Run: Phase 6.8.5.3)

- `npm ci --dry-run --include=dev`: **PASS (`exit 0`)**
- Workspace typechecks (incl. `@zuvi/commerce-api`): **5/5 PASS (`exit 0`)**
- Production builds (`genie-web` `32/32` static pages, `/api/health` dynamic): **5/5 PASS (`exit 0`)**
- Regression & config test suites: **15/15 suites, `157/157` tests PASS (`exit 0`)**
- Railway IaC validation (`railway@3.26.0`): **PASS (`tsc --noEmit` + `validateGraph()`, 0 errors, 3 resources)**
- `git diff --check`: **PASS (`exit 0`, re-verified in Phase 6.8.5.4)**

---

## 3. Final Ordered Commit Manifest (All 196 Entries)

### Commit 1 — `build(packages): add dist builds and exports for database and order-assurance` (4 files)
*Depends on:* Existing `main` (`16964f5`)

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `packages/database/package.json` | Modified (`M`) | Yes | Compiles shared workspace package to dist/ ESM JS with exports. |
| `packages/order-assurance/package.json` | Modified (`M`) | Yes | Compiles shared workspace package to dist/ ESM JS with exports. |
| `packages/database/tsconfig.build.json` | Untracked (`??`) | Yes | Compiles shared workspace package to dist/ ESM JS with exports. |
| `packages/order-assurance/tsconfig.build.json` | Untracked (`??`) | Yes | Compiles shared workspace package to dist/ ESM JS with exports. |

### Commit 2 — `feat(commerce-api): harden production security, CORS, rate limiting, and eval guard` (10 files)
*Depends on:* Commit 1 (`@zuvi/database` & `@zuvi/order-assurance` dist exports)

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `services/commerce-api/package.json` | Modified (`M`) | Yes | Removes unused cors/@types/cors and adds workspace-consistent typecheck script (Phase 6.8.5.3). |
| `services/commerce-api/src/index.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/routes/auth.routes.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/routes/cart.routes.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/routes/eval.routes.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/routes/order.routes.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/utils/token.ts` | Modified (`M`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/config/security.ts` | Untracked (`??`) | Yes | Commerce API P0 production security hardening. |
| `services/commerce-api/src/middleware/rate-limit.middleware.ts` | Untracked (`??`) | Yes | Commerce API P0 production security hardening. |
| `tests/unit/phase681-p0-security.test.ts` | Untracked (`??`) | No (test) | Verifies Commerce API P0 security controls. |

### Commit 3 — `feat(mcp-server): add stateless Streamable HTTP MCP server with 8 ordering tools` (20 files)
*Depends on:* Commit 2 (Commerce API endpoints & auth/safety rules)

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `services/mcp-server/package.json` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/client/commerce-api.client.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/config/env.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/http/node-adapter.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/index.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/server/create-server.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/cart.tools.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/discovery.tools.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/index.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/order.tools.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/tool-result.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/src/tools/tracking.tools.ts` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `services/mcp-server/tsconfig.json` | Untracked (`??`) | Yes | Stateless Streamable HTTP MCP server, CommerceApiClient, resolveMcpPort(), and 8 tools. |
| `tests/unit/cart-tools.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/commerce-api-client.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/discovery-tools.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/mcp-port-config.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/mcp-server-client-integration.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/order-tools.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |
| `tests/unit/tracking-tools.test.ts` | Untracked (`??`) | No (test) | Unit test verifying MCP client isolation, port consistency, or tool contracts. |

### Commit 4 — `feat(genie-web): add Next.js 15 frontend, BFF, OAP UI, and Gemini assistant` (117 files)
*Depends on:* Commits 1–3 (all workspace `package.json` files exist before `package-lock.json`)

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `package-lock.json` | Modified (`M`) | Yes | Unified npm workspace lockfile synced after removing unused cors/@types/cors (Phase 6.8.5.3). |
| `apps/genie-web/next.config.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/package.json` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/postcss.config.mjs` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/public/images/editorial-bowl.jpg` | Untracked (`??`) | Yes | Editorial food imagery bundled with Genie Web. |
| `apps/genie-web/public/images/editorial-south-indian.jpg` | Untracked (`??`) | Yes | Editorial food imagery bundled with Genie Web. |
| `apps/genie-web/public/images/hero-bowl.jpg` | Untracked (`??`) | Yes | Editorial food imagery bundled with Genie Web. |
| `apps/genie-web/src/app/account/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/addresses/[id]/default/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/addresses/[id]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/addresses/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/assistant/chat/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/assistant/status/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/assurance/evaluate/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/assurance/passports/[passportId]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/auth/login/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/auth/logout/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/auth/session/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/auth/signup/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/cart/items/[itemId]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/cart/items/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/cart/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/constraints/conflicts/resolve/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/constraints/restrictions/[restrictionId]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/constraints/restrictions/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/constraints/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/dishes/[id]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/dishes/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/health/route.ts` | Untracked (`??`) | Yes | Minimal process liveness endpoint for Railway health checks. |
| `apps/genie-web/src/app/api/orders/[orderId]/cancel/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/[orderId]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/[orderId]/simulate-next/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/[orderId]/track/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/confirm/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/preview/[id]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/preview/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/orders/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/profile/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/restaurants/[id]/menu/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/restaurants/[id]/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/api/restaurants/route.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/assistant/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/cart/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/checkout/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/globals.css` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/layout.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/login/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/orders/[orderId]/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/orders/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/preferences/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/restaurants/[id]/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/restaurants/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/app/signup/page.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/account/AccountDashboard.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/account/AddressManager.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/account/ConstraintLedgerView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/account/ProfileForm.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/assistant/AssistantMarkdown.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/assistant/AssistantResultCards.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/assistant/AssistantView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/auth/AuthProvider.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/auth/LoginForm.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/auth/SignupForm.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/brand/ZuviLogo.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/cart/CartProvider.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/cart/CartView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/catalog/CatalogFallbackThumb.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/catalog/DishCard.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/catalog/RestaurantDetailClient.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/catalog/RestaurantDiscoveryClient.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/checkout/CheckoutView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/dashboard/AssistantIntroSection.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/dashboard/DiscoveryPreview.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/dashboard/WelcomeHero.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/layout/AppShell.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/layout/Footer.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/layout/Navbar.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/layout/Sidebar.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/orders/OrderDetailView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/orders/OrderStatusBadge.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/orders/OrderTimeline.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/orders/OrdersListView.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/trust/AssuranceConceptSection.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/trust/OrderAssurancePassportCard.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/Badge.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/Button.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/ConfirmDialog.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/FoodImage.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/FormField.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/States.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/components/ui/Surface.tsx` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/config.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/gemini-service.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/mcp-client.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/orchestrator.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/policy.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/sanitizer.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/schemas.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/assistant/session-store.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/bff-response.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/commerce-bff.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/config.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/schemas/account.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/schemas/catalog.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/schemas/commerce.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/schemas/orders.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/session.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/lib/types.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/src/middleware.ts` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `apps/genie-web/tsconfig.json` | Untracked (`??`) | Yes | Next.js 15 frontend, BFF routes, OAP UI, and Gemini assistant (incl. Phase 6.8.5.3 polish). |
| `tests/unit/commerce-bff-security.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |
| `tests/unit/phase63-auth-schemas.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |
| `tests/unit/phase64-catalog-schemas.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |
| `tests/unit/phase65-commerce-schemas.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |
| `tests/unit/phase66-orders-schemas.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |
| `tests/unit/phase67-assistant-security.test.ts` | Untracked (`??`) | No (test) | Unit test verifying Genie Web BFF security, schemas, or Gemini safety orchestration. |

### Commit 5 — `test(evals): add Phase 6.8 live benchmark suite` (2 files)
*Depends on:* Commits 2–4

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `evals/custom-tests/phase68-benchmark.ts` | Untracked (`??`) | No (eval) | 30-scenario end-to-end live reliability & safety benchmark. |
| `evidence/phase-6.8/benchmark-results.json` | Untracked (`??`) | No (eval) | Captured 30/30 live benchmark output JSON (0 constraint violations, 0 leftover synthetic users). |

### Commit 6 — `chore(deploy): add Railway IaC config and env template` (2 files)
*Depends on:* Commits 1–4

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `.env.example` | Modified (`M`) | Deploy config | Safe env-var template (names and non-secret defaults only). |
| `.railway/railway.ts` | Untracked (`??`) | Deploy config | Project-level Railway IaC validated against railway@3.26.0 (root-anchored watchPatterns, preserve() secrets). |

### Commit 7 — `docs: update README and add Phase 6.8 audit, deployment, and evidence docs` (29 files)
*Depends on:* Commits 1–6

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `README.md` | Modified (`M`) | No (docs) | Rewritten root README reflecting actual architecture, features, commands, and honest limitations (Phase 6.8.5.3). |
| `PHASE_6_8_2_DEPLOYMENT_AUDIT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_3_HOSTING_DECISION.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_4_2_RAILWAY_IAC_VALIDATION.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_4_3_SOURCE_AND_WATCH_AUDIT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_4_ENVIRONMENT_PREPARATION.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_5_1_COMMIT_MANIFEST.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_5_2_HUMAN_ENGINEERING_AUDIT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_5_3_RELEASE_POLISH.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_5_GIT_RELEASE_AUDIT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_AUDIT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_DEMO_SCRIPT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_DEPLOYMENT.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_EVALUATION.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `PHASE_6_8_SECURITY.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |
| `evidence/phase-6.5/01-order-assurance-passport-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.5/02-order-assurance-passport-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.5/03-smart-cart-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.6/01-my-orders-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.6/02-order-details-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.6/03-order-tracking-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.6/04-my-orders-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.6/05-order-details-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.7/01-assistant-welcome-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.7/02-assistant-conversation-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.7/03-assistant-tool-results-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.7/04-assistant-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `evidence/phase-6.7/05-assistant-safety-response-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved competition screenshot (synthetic data only; zero real PII/secrets). |
| `PHASE_6_8_5_4_FINAL_RELEASE_MANIFEST.md` | Untracked (`??`) | No (docs) | Phase 6.8 release audit, validation, polish, or deployment report. |

### Excluded — Keep Local (12 files)

| Path | Status | Prod? | Reason |
|---|---|---|---|
| `apps/genie-web/next-env.d.ts` | Untracked (`??`) | No (auto-generated) | Auto-generated by Next.js; approved decision: keep excluded/untracked. |
| `evidence/phase-6.2/01-desktop-dashboard-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (outdated Phase 6.2 WIP shell). |
| `evidence/phase-6.2/02-order-assurance-section-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (outdated Phase 6.2 WIP shell). |
| `evidence/phase-6.2/03-mobile-dashboard-390x844.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (outdated Phase 6.2 WIP shell). |
| `evidence/phase-6.2/04-mobile-nav-drawer-open-390x844.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (outdated Phase 6.2 WIP shell). |
| `evidence/phase-6.3/01-login-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (shows 'Maya Demo' and outdated 'SOON' badge). |
| `evidence/phase-6.3/02-account-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (shows 'Maya Demo' and outdated 'SOON' badge). |
| `evidence/phase-6.3/03-preferences-ledger-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (shows 'Maya Demo' and outdated 'SOON' badge). |
| `evidence/phase-6.3/04-preferences-ledger-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved decision: keep local (shows 'Maya Demo' and outdated 'SOON' badge). |
| `evidence/phase-6.4/01-restaurants-discovery-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: exclude optional Phase 6.4 screenshots (keep local). |
| `evidence/phase-6.4/02-restaurant-menu-R001-desktop-1440x900.png` | Untracked (`??`) | No (evidence) | Approved decision: exclude optional Phase 6.4 screenshots (keep local). |
| `evidence/phase-6.4/03-restaurants-discovery-mobile-390x844.png` | Untracked (`??`) | No (evidence) | Approved decision: exclude optional Phase 6.4 screenshots (keep local). |

### Always Excluded (Gitignored — Verified via `git check-ignore`)
- `.env`, `apps/genie-web/.env.local`, `node_modules/`, `apps/genie-web/.next/`, `packages/*/dist/`, `services/*/dist/`, `*.tsbuildinfo`, `coverage/`, `*.log`

---

**Ready for your final approval to execute Commits 1–7 in exact order (and push to `origin/main` when approved).**
