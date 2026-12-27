# Zuvi — Phase 6.8.5.2 Human Engineering Authenticity & Evaluator Readiness Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Date:** 2026-12-27  
**Mode:** Read-only engineering & evaluator-readiness audit. **Zero** application source files modified, **zero** Git operations executed, **zero** secrets exposed.

---

## 1. Overall Evaluator-Readiness Verdict

**`STRONG ENGINEERING CORE — READY AFTER 2 QUICK P1 DOC/COPY FIXES`**

- **Backend, security, OAE/OAP, MCP, Gemini orchestration, and test rigor are genuinely strong.** A technical evaluator inspecting the code will see clear separation of concerns, deterministic safety enforcement, real Neon PostgreSQL queries, zero secret leaks, and real edge-case tests (`157/157` passing in an isolated clean install).
- **The main risks to evaluator first impressions are NOT security or architecture — they are stale documentation/copy:**
  1. Root [`README.md`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/README.md) still says *"Initial workspace scaffolding only. Application code has not been added yet."*
  2. Homepage [`WelcomeHero.tsx:13`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/apps/genie-web/src/components/dashboard/WelcomeHero.tsx#L13) and [`Sidebar.tsx:45-51`](file:///c:/Users/Maya%20P/OneDrive/Desktop/inern_projects/Zuvi/apps/genie-web/src/components/layout/Sidebar.tsx#L45-L51) still display live `"Live data pending"` / `"Phase 6.2... Foundation Build"` badges contradicting the live app right underneath them.
- **Zero P0 security, data-integrity, or correctness defects were found.**

---

## 2. Verified Engineering Evidence (Facts vs. Claims)

| Capability | Verified Status | Concrete Evidence |
|---|---|---|
| **Real Neon PostgreSQL integration** | **Verified** | Drizzle ORM + `@neondatabase/serverless` in `@zuvi/database`; live dataset (120 restaurants, 3,000 dishes) queried across `commerce-api` services; zero mock listings in frontend. |
| **API → BFF → Frontend data flow** | **Verified** | 33 Next.js App Router BFF endpoints call `commerceBffRequest()` (`commerce-bff.ts`) with strict path validation, `redirect: "error"`, `10s` timeout, and `HttpOnly` cookie token injection. Browser never contacts Neon or receives JWTs. |
| **Deterministic OAE/OAP enforcement** | **Verified** | `evaluateOrderAssurance()` runs 6 independent validators (`catalogue`, `diet`, `allergen`, `budget`, `eta`, `preference`); `BLOCK > UNCERTAIN > PASS`; empty/missing allergen metadata never evaluates as safe for restricted users; `> ₹2,000` sets `requiresExtraConfirmation`. |
| **MCP tool integration** | **Verified** | Stateless Streamable HTTP server (`@modelcontextprotocol/server@2.6.0`), fresh per-request `CommerceApiClient`, 8 registered tools, strict Zod v4 schemas rejecting `userId`/`price`/extra keys, `resolveMcpPort()` fail-fast guard. |
| **Gemini orchestration + backend validation** | **Verified** | Server-side `@google/genai` (`gemini-3.5-flash-lite`, `v1beta`), hard 6-tool allowlist structurally blocking `place_order`/`cancel_order`, `maxToolCalls=5`, prompt-injection wrapping (`sanitizer.ts`). |
| **Auth, authorization & P0 security** | **Verified** | HS256 JWT + `timingSafeEqual`, fail-fast `AUTH_TOKEN_SECRET` in prod, strict CORS allowlist, bounded `TRUST_PROXY`, in-memory rate limiting, disabled prod `/api/eval/token` (`403`), `HttpOnly`/`SameSite=Lax`/`Secure` cookie, CSRF `Origin`/`Host` matching. |
| **Meaningful tests & clean install** | **Verified (Phase 6.8.5.1)** | Isolated `npm ci --include=dev` (`exit 0`, 198 packages), 5/5 typechecks, 5/5 builds, 15/15 test suites (`157/157` tests). Phase 6.8 benchmark JSON records `30/30` scenarios, `0` constraint violations, `cleanup: { deleted: 9, remaining: 0 }`. |
| **Honest handling of missing/simulated data** | **Verified** | Missing allergen metadata shows explicit `UNCERTAIN` warnings; simulated tracking displays `isSimulated: true` & non-GPS banner; `/api/health` is honestly documented as process liveness only. |
| **Cloud deployment runtime** | **NOT yet verified** | `.railway/railway.ts` passed strict `railway@3.26.0` SDK type + graph validation (`0 errors, 3 resources`), but remote `railway config plan` and live cloud HTTPS/WireGuard tests have not run yet. |

---

## 3. Code Quality & Authenticity Findings (Concrete Evidence Only)

1. **Stale scaffolding `README.md` (`README.md:1-32`):** Claims *"Application code has not been added yet"* and lists obsolete `packages/shared/` and `packages/policy-engine/` directories instead of `packages/order-assurance/`.
2. **Stale WIP text live on `/` homepage:**
   - `apps/genie-web/src/components/dashboard/WelcomeHero.tsx:13` displays `<PreviewTag>Interface foundation · Live data pending</PreviewTag>` directly above line 58 which says *"Connected to the live Neon PostgreSQL catalogue"*.
   - `apps/genie-web/src/components/layout/Sidebar.tsx:45-51` renders `"FOUNDATION BUILD — Phase 6.2 sets up the interface shell and safety architecture. Live sign-in, menus, cart, and AI ordering connect in subsequent steps."`
3. **Process-narrative comments referencing build phases (not design intent):**
   - `apps/genie-web/src/middleware.ts:4-6`: *"Minimal Phase 6.2 middleware... Auth-protected route gating will be enabled in Phase 6.3."* (Misleading — gating is implemented in pages/BFF routes, not middleware.)
   - `apps/genie-web/src/lib/assistant/session-store.ts:7`: *"Per Phase 6.7 scope rules..."* (Explains a past prompt rather than the architectural tradeoff of in-memory storage.)
4. **Oversized files that increase cognitive load during live Q&A:**
   - `services/commerce-api/src/services/order.service.ts` — **1,043 lines** (`confirmOrder` alone spans lines `565–936`, ~370 lines).
   - `apps/genie-web/src/components/account/ConstraintLedgerView.tsx` — **843 lines**.
   - `apps/genie-web/src/lib/assistant/orchestrator.ts` — **775 lines** (713 non-blank).
   - `apps/genie-web/src/components/catalog/RestaurantDiscoveryClient.tsx` — **700 lines**.
5. **Duplicated secret-redaction regexes (4 separate implementations):**
   - `apps/genie-web/src/lib/commerce-bff.ts:46-50`
   - `apps/genie-web/src/lib/assistant/sanitizer.ts:31-33`
   - `services/mcp-server/src/client/commerce-api.client.ts:60-65`
   - `services/mcp-server/src/http/node-adapter.ts:14-15`
   *(Sound security intent, slightly divergent patterns — e.g. `node-adapter.ts` omits JWT redaction while the other 3 include it.)*
6. **Duplicated URL validation helpers (3 separate implementations):**
   - `apps/genie-web/src/lib/config.ts:6` (`httpUrlSchema`)
   - `apps/genie-web/src/lib/assistant/mcp-client.ts:34` (`validateMcpEndpointUrl`)
   - `services/mcp-server/src/config/env.ts:68` (`httpUrlSchema`)
7. **Unused dependency & minor workspace inconsistency:**
   - `services/commerce-api/package.json` still includes unused `cors` (`^2.8.6`) and `@types/cors` (`^2.8.19`) — zero imports in `services/commerce-api/src/`.
   - `services/commerce-api/package.json` lacks a `"typecheck"` npm script (all other 4 workspaces have one).
   - TypeScript version split: `genie-web` pins `^5.8.3` while root/`commerce-api`/`mcp-server`/`database`/`order-assurance` use `^7.1.2` (practical for Next.js 15 compatibility, good to be ready to explain).
8. **Minor unreachable/polish items:**
   - `apps/genie-web/src/components/layout/Navbar.tsx:106-120` keeps a disabled `"Soon"` branch that is no longer needed once all nav items are live.
   - `apps/genie-web/src/components/assistant/AssistantMarkdown.tsx:60-165` does not parse horizontal rules (`---`), so Gemini's `---` renders literally (visible in `evidence/phase-6.7/05`).
   - 12+ phase-numbered root markdown files (`PHASE_6_8_*.md`) clutter the repo root; evaluators prefer one clear `README.md` with concise architecture/run docs and reports grouped under `docs/`.

---

## 4. Git Commit Manifest Review (`PHASE_6_8_5_1_COMMIT_MANIFEST.md`)

- **Coherence & granularity:** Strong. Each of the 7 commits maps to one clear engineering concern (shared package builds → Commerce API security → MCP server → Genie Web + lockfile → eval benchmark → Railway IaC → docs/evidence).
- **Dependency order:** **Verified sound.** Commit 1 builds `@zuvi/database` and `@zuvi/order-assurance` to `dist/` before Commit 2 (`commerce-api`) consumes them (confirmed experimentally: `TS2307` before build, `exit 0` after). `package-lock.json` is committed in Commit 4 once every workspace `package.json` exists in history.
- **Honest minor tradeoff:** Commit 4 (`genie-web`, 117 files) is large because it introduces the entire frontend + BFF + Gemini assistant together. That is truthful and honest (do **not** fabricate fake intermediate commits or timestamps!), though briefly summarizing its 3 internal layers in the commit body helps evaluators scan it.
- **Commit messages:** Clear Conventional Commits format; accurately reflect real changes with zero exaggerated claims.
- **Excluded/optional files:** Excluding `evidence/phase-6.2/` (WIP UI) and `evidence/phase-6.3/` (`Maya Demo` name), keeping `apps/genie-web/next-env.d.ts` untracked, and committing `evidence/phase-6.5–6.7/` + `benchmark-results.json` is sensible and honest.
- **No history rewriting:** Preserves existing commits (`16964f5` and prior) untouched.

---

## 5. Top 15 Files You Should Personally Understand Before Evaluation

| # | File | What It Does & Why It Exists | Key Decision / Function | Likely Evaluator Question |
|---:|---|---|---|---|
| 1 | `packages/order-assurance/src/engine/assurance.engine.ts` | Core Order Assurance Engine orchestrating 6 independent validators | `evaluateOrderAssurance()` — enforces `BLOCK > UNCERTAIN > PASS` and `> ₹2,000` extra confirmation | *"Why doesn't the LLM decide whether an order is safe?"* |
| 2 | `packages/order-assurance/src/validators/allergen.validator.ts` | Deterministic allergen safety checker | Missing/empty allergen metadata yields `UNCERTAIN` for restricted users, never `PASS` | *"What happens if a restaurant forgets to list allergens?"* |
| 3 | `packages/order-assurance/src/engine/constraint-ledger.ts` | Protects saved dietary/allergy rules from silent relaxation | Logs conflicts unless `explicitSafetyOverride=true` | *"How do you stop a chat prompt from overriding a peanut allergy?"* |
| 4 | `packages/order-assurance/src/passport/passport.generator.ts` | Builds deterministic Order Assurance Passport (OAP) with integrity hash | Non-credential audit snapshot of checks, ledger version & hash | *"How is the OAP different from a JWT or medical guarantee?"* |
| 5 | `services/commerce-api/src/services/order.service.ts` | Order preview, high-value gate, single-use confirmation, snapshot storage | `createOrderPreview()`, `confirmOrder()` — invalidates stale previews & enforces backend prices | *"How do you stop replay attacks or tampered client prices?"* |
| 6 | `services/commerce-api/src/config/security.ts` | Production P0 security policies | `validateAuthTokenSecret()`, `parseAllowedOrigins()`, `parseTrustProxy()`, `createEvalEndpointGuard()` | *"Why do you reject `TRUST_PROXY=true`?"* |
| 7 | `services/commerce-api/src/middleware/auth.middleware.ts` | Verifies Bearer HS256 JWT and loads authoritative user from DB | `requireAuth()` — populates `req.auth` from verified token + DB existence check | *"What if a user is deleted while their JWT hasn't expired?"* |
| 8 | `services/commerce-api/src/middleware/rate-limit.middleware.ts` | Bounded sliding-window in-memory rate limiter | `getSafeClientIp()` uses socket IP unless bounded `trust proxy` is set | *"How does this behave behind Railway's proxy or across 2 replicas?"* |
| 9 | `services/mcp-server/src/server/create-server.ts` | Creates stateless per-request `McpServer` + request-scoped API client | Captures `authorization` per request; zero global user state | *"How do you prevent User A's token from leaking to User B?"* |
| 10 | `services/mcp-server/src/client/commerce-api.client.ts` | Hardened HTTP client used by MCP tools | Relative `/api/...` guard, `redirect: "error"`, body-read timeout, secret redaction | *"Why forbid redirects when forwarding `Authorization`?"* |
| 11 | `services/mcp-server/src/config/env.ts` | Strict MCP runtime configuration & host/origin allowlists | `resolveMcpPort()` tracks `PORT` & fails fast on `MCP_PORT` mismatch | *"Why do you validate `Host` and `Origin` even inside a private network?"* |
| 12 | `apps/genie-web/src/lib/commerce-bff.ts` | Server-only BFF proxy between Next.js routes and Commerce API | `validateApiPath()` blocks traversal/`%2e%2e`/external URLs; reads JWT from `HttpOnly` cookie | *"Where is the user's JWT stored and can browser JS read it?"* |
| 13 | `apps/genie-web/src/lib/session.ts` | Cookie helper & CSRF protection for mutating BFF routes | `isSafeSameOriginRequest()` checks `Origin` vs `Host` and `sec-fetch-site` | *"How do you protect cookie-authenticated `POST` routes from CSRF?"* |
| 14 | `apps/genie-web/src/lib/assistant/orchestrator.ts` | Multi-turn Gemini ↔ MCP tool loop & grounded UI card builder | Hard 6-tool allowlist, `maxToolCalls=5`, untrusted tool wrapping, `rawModelParts` (`thoughtSignature`) | *"What if Gemini tries to call `place_order` directly?"* |
| 15 | `.railway/railway.ts` | Project-level Railway Infrastructure as Code | `github()` root `/`, root-anchored `/watchPatterns`, `preserve()` secrets, `replicas: 1`, `ON_FAILURE` | *"Why is `replicas` pinned to `1` and why `npm ci --include=dev`?"* |

---

## 6. Prioritized Corrections

| Priority | File & Lines | Evidence | Why an Evaluator Might Question It | Recommended Correction | Mandatory Before Release? |
|---|---|---|---|---|:---:|
| **P0** | — | None found across 281 files & 75 static bundle files. | — | No P0 fix needed. | — |
| **P1** | `README.md:1-32` | Says *"Initial workspace scaffolding only"* and names `packages/shared/`, `packages/policy-engine/`. | First file evaluators read; contradicts the entire finished project. | Replace with concise project overview, real architecture diagram, workspace layout, local run steps, safety model, and link to key docs. | **Strongly recommended** |
| **P1** | `WelcomeHero.tsx:13`, `Sidebar.tsx:45-51` | Live homepage says `"Live data pending"` & `"Phase 6.2... Foundation Build"` while querying live Neon data. | Looks unfinished or contradictory during a live demo! | Update badge to e.g. `"Live Neon catalogue"` and update/remove the Foundation Build sidebar card. | **Strongly recommended** |
| **P1** | `session-store.ts`, `rate-limit.middleware.ts` | In-memory state resets on restart; limits scaling to `replicas: 1`. | Classic production architecture question. | Document clearly (already done in docs); migrate to Redis only when scaling past 1 replica. | No (explain clearly) |
| **P2** | `middleware.ts:4-6`, `session-store.ts:7`, `Navbar.tsx:106-120` | Stale `"Phase 6.2/6.7"` comments & unreachable `"Soon"` branch. | Suggests iterative layering without a cleanup pass. | Update comments to explain *why* (not phase history); remove dead `"Soon"` branch. | No |
| **P2** | `services/commerce-api/package.json` | Unused `cors` & `@types/cors`; missing `"typecheck"` script. | Shows minor dependency drift after Phase 6.8.1. | Remove unused `cors` deps and add `"typecheck": "tsc --noEmit"`. | No |
| **P2** | `commerce-bff.ts:46-50`, `sanitizer.ts:31-33`, `commerce-api.client.ts:60-65`, `node-adapter.ts:14-15` | 4 separate redaction regex sets (`node-adapter.ts` omits JWT regex). | Risk of security fixes diverging across copies. | Extract a shared redaction helper later (or align `node-adapter.ts` to include JWT redaction). | No |
| **P2** | `order.service.ts` (1,043 lines), `ConstraintLedgerView.tsx` (843 lines), `orchestrator.ts` (775 lines) | Large monolithic files (e.g. `confirmOrder` ~370 lines). | Harder to scan and debug under pressure. | Refactor into cohesive sub-modules post-release (do not churn working code right before demo). | No |
| **P3** | `AssistantMarkdown.tsx:60-165` | `---` renders literally as text. | Minor visual glitch in assistant replies. | Add `if (/^-{3,}$/.test(trimmed)) return <hr ... />`. | No |
| **P3** | Root `PHASE_6_8_*.md` (12 files) | Many phase-numbered markdown reports in repo root. | Clutters root view on GitHub. | Optional: move audit reports under `docs/audits/` and link from `README.md`. | No |

---

## 7. Final Release Recommendations

1. **Before pushing publicly (10-minute high-impact polish):**
   - Update root **`README.md`** to reflect the real working Zuvi platform.
   - Remove the stale `"Live data pending"` tag (`WelcomeHero.tsx:13`) and `"Phase 6.2... Foundation Build"` box (`Sidebar.tsx:45-51`).
   - *(Optional tiny polish)* Remove unused `cors` / `@types/cors`, add `"typecheck"` script to `services/commerce-api/package.json`, add `---` `<hr>` support in `AssistantMarkdown.tsx`, and clean the 2 stale phase comments.
2. **Do NOT refactor oversized working files right before submission:** `order.service.ts`, `ConstraintLedgerView.tsx`, and `orchestrator.ts` are thoroughly tested (`157/157` passing + `30/30` live benchmark). Rewriting them introduces regression risk with little demo upside; explain their structure clearly instead using Section 5 above.
3. **Keep the honest 7-commit plan** from `PHASE_6_8_5_1_COMMIT_MANIFEST.md` (no fabricated history or timestamps).

*Waiting for your approval before making any edits or Git operations.*
