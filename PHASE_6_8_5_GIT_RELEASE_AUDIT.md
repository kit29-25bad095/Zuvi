# Zuvi — Phase 6.8.5 Git Release Preparation & Pre-Push Security Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Repository:** `kit29-25bad095/Zuvi` (`https://github.com/kit29-25bad095/Zuvi.git`)  
**Target Branch:** `main`  
**Date:** 2026-12-27  
**Mode:** Audit & release preparation ONLY — **no** `git add`, `git commit`, `git push`, `git tag`, `git reset`, `git stash`, deletion, deployment, Neon change, or secret disclosure performed.

---

## 1. Git Working-Tree Summary

- **Current branch:** `main` (tracking `origin/main`)
- **Remote:** `origin → https://github.com/kit29-25bad095/Zuvi.git`
- **Staged changes:** **None** (`git diff --cached --stat` empty)
- **Deleted tracked files:** **None**
- **Latest existing commit (`HEAD`):** `16964f5 feat: integrate persistent constraint ledger with OAE and orders` (preceded by `36fcc63`, `72779e9`, `ca0ee3e`, `654f676`, `d22e675`, `36a482e`, `6006de3`, `32ffa9b`, `d0e94d5`, `363465b`, `04abfea`)
- **Tracked modified files (10):**
  - `.env.example` (+27)
  - `package-lock.json` (+2,697 / -242)
  - `packages/database/package.json` (+10)
  - `packages/order-assurance/package.json` (+9)
  - `services/commerce-api/src/index.ts` (+19)
  - `services/commerce-api/src/routes/auth.routes.ts` (+15)
  - `services/commerce-api/src/routes/cart.routes.ts` (+16)
  - `services/commerce-api/src/routes/eval.routes.ts` (+13)
  - `services/commerce-api/src/routes/order.routes.ts` (+16)
  - `services/commerce-api/src/utils/token.ts` (+15)
- **Untracked files (179 prior to this report; 180 including this file):**
  - `apps/genie-web/` — **111** files (Next.js 15 app, 33 API/BFF routes including `/api/health`, components, `lib/`, `public/images/` 3 files / 2.23 MB, `next-env.d.ts`, configs)
  - `services/mcp-server/` — **13** files (stateless Streamable HTTP MCP server, 8 tools, `CommerceApiClient`, `env.ts` with `resolveMcpPort`, configs)
  - `services/commerce-api/` — **2** new files (`src/config/security.ts`, `src/middleware/rate-limit.middleware.ts`)
  - `packages/` — **2** new files (`packages/database/tsconfig.build.json`, `packages/order-assurance/tsconfig.build.json`)
  - `tests/unit/` — **14** unit test suites
  - `evals/` — **1** file (`evals/custom-tests/phase68-benchmark.ts`)
  - `evidence/` — **25** files (`2.86 MB` total across `phase-6.2` through `phase-6.8`)
  - `.railway/` — **1** file (`.railway/railway.ts`)
  - `PHASE_6_8_*.md` — **10** phase audit/prep reports (+ this `PHASE_6_8_5_GIT_RELEASE_AUDIT.md` = 11)

---

## 2. Secret Scan Findings (Redacted — Zero Values Printed)

Scanned **281** tracked + untracked candidate files (excluding images) against both **exact live local secret values** (loaded strictly in memory from `.env` and `apps/genie-web/.env.local`) and **credential regex patterns**:

| Check | Result |
|---|---|
| Unignored non-example `.env*` files | **0** |
| Exact matches against live `.env` / `.env.local` secrets | **0** |
| Hardcoded `Bearer` tokens, private keys, or `npg_` passwords | **0** |
| Regex pattern matches (synthetic fixtures only — verified manually) | **5** (all confirmed synthetic redaction-test strings!) |
| Client-bundle secret scan (`apps/genie-web/.next/static`, 75 files) | **0 secret values leaked** (only static UI label `"GEMINI_API_KEY not set"`) |
| `.railway/railway.ts` secret check | **0 secrets** (`DATABASE_URL`, `AUTH_TOKEN_SECRET`, `GEMINI_API_KEY` use `preserve()`) |
| `.env.example` check | **Safe** (variable names and non-secret defaults/empty placeholders only) |
| Debug routes / auth bypasses / stray `console.log()` | **0 bypasses** (only 3 clean startup/shutdown `console.log` lines; `/api/eval/token` disabled by default in production -> `403`) |

**Verified Synthetic Regex Hits (Safe — Do Not Flag as Real Leaks):**
- `tests/unit/commerce-api-client.test.ts:9` — `SAMPLE_JWT` dummy string ending in `signatureValueHere123`
- `tests/unit/commerce-bff-security.test.ts:229,231` — `sanitizeBffMessage()` unit test using fake JWT + `postgres://u:p@h/db`
- `tests/unit/phase67-assistant-security.test.ts:386` — `sanitizeAssistantText()` unit test using `AIzaSyDUMMYKEY...` + `postgresql://u:p@host/db`

**Intentional Simulation / Evaluation Routes Noted (Protected, Not Bypasses):**
- `POST /api/eval/token` (`services/commerce-api/src/routes/eval.routes.ts`) — disabled by default in production (`403 EVAL_ENDPOINT_DISABLED`); requires explicit `ENABLE_EVAL_TOKEN_API=true` AND `>= 24`-char `EVAL_TOKEN_API_KEY`.
- `POST /api/orders/[orderId]/simulate-next` (`apps/genie-web/src/app/api/orders/[orderId]/simulate-next/route.ts`) — requires valid authenticated `zuvi_session`, CSRF check, and backend ownership enforcement; supports deterministic simulated order tracking (`isSimulated: true`).

---

## 3. Ignore Rules Review (`.gitignore` + `git check-ignore`)

| Path | Status | Rule |
|---|---|---|
| `.env` | **IGNORED** | `.gitignore:14:.env` |
| `apps/genie-web/.env.local` | **IGNORED** | `.gitignore:15:.env.*` |
| `.env.example` | **TRACKED (safe template)** | `.gitignore:16:!.env.example` |
| `apps/genie-web/.next` | **IGNORED** | `.gitignore:10:.next/` |
| `node_modules/` | **IGNORED** | `.gitignore:2:node_modules/` |
| `services/commerce-api/dist`, `services/mcp-server/dist`, `packages/*/dist` | **IGNORED** | `.gitignore:7:dist/` |
| `apps/genie-web/tsconfig.tsbuildinfo` | **IGNORED** | `.gitignore:11:*.tsbuildinfo` |
| `coverage/`, `*.log` | **IGNORED** | `.gitignore:20,27` |
| `apps/genie-web/next-env.d.ts` | **NOT IGNORED (untracked)** | Auto-generated by Next.js — optional to commit or add to `.gitignore` |

---

## 4. Repository Completeness Findings

- **Complete and ready:**
  - Root `package.json`, `package-lock.json`, `.env.example`, `.gitignore`
  - `packages/database` (+ `tsconfig.build.json` + `dist/` exports)
  - `packages/order-assurance` (+ `tsconfig.build.json` + `dist/` exports)
  - `services/commerce-api` (+ P0 `security.ts` & `rate-limit.middleware.ts`)
  - `services/mcp-server` (complete 8-tool MCP server + `resolveMcpPort`)
  - `apps/genie-web` (complete Next.js 15 frontend + 33 API/BFF routes incl. `/api/health` + 3 images in `public/images/`)
  - `tests/unit/` (14 suites) + `evals/custom-tests/phase68-benchmark.ts`
  - `.railway/railway.ts` (zero deprecated `railway.json` / `railway.toml` files remain)
  - Zero `file:` or `link:` local-only dependencies across all 6 `package.json` files.
- **Minor non-blocking note:** `cors` remains an unused dependency in `services/commerce-api/package.json` (kept intentionally unchanged in this audit).

---

## 5. Lockfile Reproducibility, Build & Test Results

- **`npm ci --dry-run --include=dev`:** **PASS (`exit 0`)**
  - Output: `add @zuvi/mcp-server 0.0.0 / remove mcp-server 0.0.0`
  - Explanation: `package-lock.json` is already updated to `"name": "@zuvi/mcp-server"` (line 5391); local `node_modules/` only has a stale pre-rename symlink that a real `npm ci --include=dev` on Railway (or locally) clears automatically. **No lockfile edit required.**
  - *Honesty note:* Full destructive in-place `npm ci --include=dev` was **not** executed so local `node_modules` inside OneDrive would not be wiped without your confirmation.
- **Workspace typechecks (verified in Phase 6.8.4.2; no app code edited since):** **5/5 passed (`exit 0`)**
- **Production builds (verified in Phase 6.8.4.1; no app code edited since):** **5/5 passed (`exit 0`)** (`genie-web`: `32/32` static pages, `/api/health` dynamic)
- **Regression & config test suites (verified in Phase 6.8.4.2; no test/app code edited since):** **15/15 suites passed (`157/157` tests)**
- **Railway IaC validation (verified in Phase 6.8.4.3 against `railway@3.26.0`):** **strict `tsc --noEmit` PASS (`exit 0`) + runtime `validateGraph()` PASS (`0 errors, 3 resources`)**
- **`git diff --check`:** **PASS (`exit 0`, LF/CRLF warnings only)**

---

## 6. Proposed Dependency-Aware Commit Plan (Do NOT Run Yet)

1. **`build(packages): add dist builds and exports for database and order-assurance`**
   - Files: `packages/database/package.json`, `packages/database/tsconfig.build.json`, `packages/order-assurance/package.json`, `packages/order-assurance/tsconfig.build.json`
   - Why: Required so plain Node.js production builds of `commerce-api` import compiled ESM JS instead of raw `.ts`.
   - Depends on: existing `main` (`16964f5`).

2. **`feat(commerce-api): harden production security, CORS, rate limiting, and eval guard`**
   - Files: `services/commerce-api/src/config/security.ts`, `services/commerce-api/src/middleware/rate-limit.middleware.ts`, `services/commerce-api/src/index.ts`, `services/commerce-api/src/utils/token.ts`, `services/commerce-api/src/routes/auth.routes.ts`, `services/commerce-api/src/routes/cart.routes.ts`, `services/commerce-api/src/routes/eval.routes.ts`, `services/commerce-api/src/routes/order.routes.ts`, `tests/unit/phase681-p0-security.test.ts`
   - Why: Self-contained P0 security hardening (persistent `AUTH_TOKEN_SECRET`, strict CORS, bounded `TRUST_PROXY`, rate limiting, disabled prod `/api/eval/token`).
   - Depends on: Commit 1.

3. **`feat(mcp-server): add stateless Streamable HTTP MCP server with 8 ordering tools`**
   - Files: `services/mcp-server/**`, `tests/unit/commerce-api-client.test.ts`, `tests/unit/mcp-server-client-integration.test.ts`, `tests/unit/mcp-port-config.test.ts`, `tests/unit/discovery-tools.test.ts`, `tests/unit/cart-tools.test.ts`, `tests/unit/order-tools.test.ts`, `tests/unit/tracking-tools.test.ts`
   - Why: Complete MCP service + `resolveMcpPort()` + its 7 unit test suites.
   - Depends on: Commit 2 (calls Commerce API endpoints).

4. **`feat(genie-web): add Next.js 15 frontend, BFF, OAP UI, and Gemini assistant`**
   - Files: `apps/genie-web/**` *(decide whether to include or gitignore `next-env.d.ts`)*, `tests/unit/commerce-bff-security.test.ts`, `tests/unit/phase63-auth-schemas.test.ts`, `tests/unit/phase64-catalog-schemas.test.ts`, `tests/unit/phase65-commerce-schemas.test.ts`, `tests/unit/phase66-orders-schemas.test.ts`, `tests/unit/phase67-assistant-security.test.ts`, `package-lock.json`
   - Why: Complete frontend, BFF, `/api/health`, dynamic `PORT` start script, Gemini orchestrator, food imagery, and matching unit tests + workspace lockfile.
   - Depends on: Commits 2 & 3.

5. **`test(evals): add Phase 6.8 live benchmark suite`**
   - Files: `evals/custom-tests/phase68-benchmark.ts`
   - Why: Automated 30-scenario end-to-end reliability & safety benchmark.
   - Depends on: Commits 2–4.

6. **`chore(deploy): add Railway IaC config and env template`**
   - Files: `.railway/railway.ts`, `.env.example`
   - Why: Project-level Railway IaC (validated vs. `railway@3.26.0`, root-anchored watch patterns, preserved secrets) and safe env template.
   - Depends on: Commits 1–4.

7. **`docs: add Phase 6.8 audit, security, deployment, and evidence documentation`**
   - Files: `PHASE_6_8_*.md` (11 markdown reports) and *optionally* `evidence/` (25 files, `2.86 MB`)
   - Why: Competition evidence, audit trail, demo script, and deployment runbooks. *(Optional: omit screenshots from Git if you prefer a smaller repo; `benchmark-results.json` is only 12.6 KB.)*
   - Depends on: Commits 1–6.

---

## 7. Files That Should NOT Be Committed

- `.env` *(gitignored — real `DATABASE_URL`)*
- `apps/genie-web/.env.local` *(gitignored — real `GEMINI_API_KEY`)*
- `apps/genie-web/.next/`, `node_modules/`, `*/dist/`, `*.tsbuildinfo` *(gitignored build/install artifacts)*
- **Optional decision for user:**
  - `apps/genie-web/next-env.d.ts` *(Next.js auto-generated; either commit or add to `.gitignore`)*
  - `evidence/phase-6.2/`–`phase-6.7/*.png` *(24 screenshots, `2.85 MB` — safe with no secrets detected, include only if desired for GitHub/competition evidence)*

---

## 8. Railway Release Readiness

- **Locally verified:** `.railway/railway.ts` present and valid vs. `railway@3.26.0`; all 3 services target `kit29-25bad095/Zuvi` branch `main` at root `/`; root-anchored `watchPatterns` cover root manifests + `@zuvi/database` + `@zuvi/order-assurance`; build/start commands verified; zero deprecated `railway.json` / `railway.toml` files remain; zero secrets in Git.
- **Requires actual Railway project (deployment-stage):**
  1. Push commits to `origin/main` on GitHub.
  2. Authorize Railway's GitHub App on `kit29-25bad095/Zuvi`.
  3. Install Railway CLI (`>= 5.42.1`), run `railway link`, then run **`railway config plan`** before any `railway config apply`.
  4. Set preserved secrets (`DATABASE_URL`, `AUTH_TOKEN_SECRET`, `GEMINI_API_KEY`) in Railway Variables and generate a public HTTPS domain on `genie-web` only.

---

## 9. Remaining Blockers / Warnings

1. **Full destructive `npm ci --include=dev` was dry-run only** (passed `exit 0`; noted stale local `node_modules/mcp-server` pre-rename symlink).
2. **Visual screenshot PII check:** Text/binary regex scan checked all text files cleanly; visually spot-check the 24 PNG screenshots in `evidence/` only if you plan to commit them (synthetic test accounts were used, no production users exist).
3. **Uncommitted local workspace** & **unrun remote `railway config plan`** (expected until you approve committing, pushing, and linking Railway).
4. **Local `.env` lacks `AUTH_TOKEN_SECRET`** (non-blocking for Git release; required in Railway production!).
5. **Minor non-blocking notes:** unused `cors` dep in `services/commerce-api/package.json`; CRLF line-ending warnings on Windows.

---

## 10. Final Readiness Verdict

**`READY WITH WARNINGS`** — **Zero real secrets, zero unignored `.env` files, zero auth bypasses, clean `npm ci --dry-run --include=dev`, validated `.railway/railway.ts`, and complete dependency-aware commit plan.** The only warnings are intentional/non-blocking items (`npm ci` was dry-run only, optional decision on `next-env.d.ts` and `evidence/*.png`, CRLF warnings, and expected deployment-stage Railway `config plan`). Waiting for your review before any Git operation.
