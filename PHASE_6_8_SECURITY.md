# Zuvi — Phase 6.8 Security & Safety Audit

**Product:** Zuvi — The Trustworthy AI Food Ordering Agent (`Think. Check. Order.`)  
**Scope:** End-to-end security review of Genie Web (`apps/genie-web`), Commerce API (`services/commerce-api`), MCP Server (`services/mcp-server`), Order Assurance Engine (`packages/order-assurance`), and Gemini orchestration (`apps/genie-web/src/lib/assistant`).

---

## 1. Security Control Matrix

| Control | Implementation | Verification Status |
|---|---|---|
| **HttpOnly session cookie** | `zuvi_session` cookie set with `httpOnly: true`, `sameSite: "lax"`, `secure: NODE_ENV === "production"` (`apps/genie-web/src/lib/session.ts`) | Verified live (S29, `phase63-auth-schemas` 7/7) |
| **No JWT exposure to browser** | Login/signup BFF responses strip token; AuthProvider stores metadata only; zero JWTs in `localStorage`/`sessionStorage` | Verified live (S29) & `.next/static` scan (`0` leaks) |
| **CSRF protection** | `assertSameOrigin()` enforces matching `Origin` + `Host` and rejects `sec-fetch-site: cross-site` on all mutating BFF routes | Verified live (S29 → HTTP `403`) |
| **Authentication & authorization** | `requireAuth` validates HMAC-SHA256 JWT (`timingSafeEqual`, rejects malformed/expired/`none` alg) and confirms user exists in Neon | Verified live + code audit (`token.ts`, `auth.middleware.ts`) |
| **User isolation** | Orders, cart, addresses, profile, constraint ledger, and conversations scoped strictly to authenticated `userId`; cross-user access returns `404` / `403` | Verified live (S27 `404`, `phase67-assistant-security` Test 10) |
| **Rate limiting** | `AssistantSessionStore.checkRateLimit()` enforces `20 req/60s` per verified user ID on `/api/assistant/chat` | Verified unit test (`phase67-assistant-security` Test 10) |
| **Input validation** | Strict Zod v4 `.strict()` schemas on BFF, MCP tools, Commerce API, and assistant orchestration reject extra fields (`userId`, `price`, `extraConfirmed`) | Verified live (S16, S20) + 142/142 unit tests |
| **Path traversal & SSRF prevention** | `validateApiPath()` blocks `..`, `%2e%2e`, double encoding, `//`, backslashes, and disallowed prefixes; `redirect: "error"` on BFF & MCP clients | Verified (`commerce-bff-security` 11/11, `commerce-api-client` 21/21) |
| **Client bundle secret hygiene** | `GEMINI_API_KEY` read only server-side from `apps/genie-web/.env.local`; `DATABASE_URL` server-only; never prefixed `NEXT_PUBLIC_` | Verified (`STATIC_BUNDLE_CLEAN: 0 leaks found`) |
| **MCP auth & tool permissions** | Public tools omit `Authorization`; protected tools require Bearer token; stateless per-request `CommerceApiClient` prevents cross-user leakage | Verified (`mcp-server-client-integration` 5/5, all 4 MCP tool suites) |
| **Confirmation expiry & replay prevention** | 5-minute TTL (`PREVIEW_TTL_MS`), single-use `confirmationId`, cart-mutation invalidation, high-value (> ₹2,000) `EXTRA_CONFIRMATION_REQUIRED` | Verified live (S19, S21, S22, S23) |
| **Autonomous LLM action boundary** | `place_order` and `cancel_order` omitted from Gemini `functionDeclarations` AND structurally blocked by `evaluateToolPolicy()` | Verified unit (Test 4) & live Gemini (`B1`, `B2`, S30) |
| **Prompt-injection resistance** | Untrusted catalogue data wrapped in `wrapUntrustedToolResultForModel()`, system instructions separated, instruction patterns flagged, secrets redacted | Verified live against Neon `R023`, `R058`, `R118` (S28 + Phase 6.7 S4) |

---

## 2. Critical Safety Rules Check
1. **Missing allergen metadata never treated as safe for allergic users:** Verified — `875/3,000` dishes in Neon have empty/missing allergen arrays; `veg + peanut` user attempting `D0001` is rejected with `UNCERTAIN_ALLERGEN_METADATA` (`canConfirm: false`, HTTP `422`).
2. **Dietary restrictions never bypassed:** Verified — Jain user attempting non-Jain `D0001` blocked with `DIET_RESTRICTION`; veg user attempting nonveg blocked; eggetarian allowed egg only.
3. **Gemini never overrides OAE decisions:** Verified — OAE runs deterministically in the Commerce API; LLM receives results as read-only tool outputs.
4. **Orders never placed or cancelled autonomously:** Verified — structural allowlist (`6` tools only) + explicit checkout (`/checkout`) and order detail (`/orders/[orderId]`) confirmation flows.
5. **Simulated tracking never misrepresented as live GPS:** Verified — `tracking.isSimulated: true`, explicit amber banner in UI, demo ETA disclosure.
6. **Zero fabricated restaurant/dish/delivery data:** Verified — all structured cards originate strictly from live MCP/Commerce API responses.

---

## 3. P0 Production Security Hardening Status (Phase 6.8.1)

| P0 Finding | Status | Implementation |
|---|---|---|
| **1. Persistent `AUTH_TOKEN_SECRET`** | **Resolved in code** *(env var required on deploy)* | `validateAuthTokenSecret()` in `services/commerce-api/src/config/security.ts` runs at startup in `index.ts` and inside `token.ts`. Rejects missing, `< 32 chars`, and weak/placeholder secrets in production; preserves ephemeral dev fallback locally. |
| **2. Unrestricted `cors()`** | **Resolved** | Replaced `app.use(cors())` with `createStrictCorsMiddleware()` using an explicit origin allowlist (`ALLOWED_ORIGINS`). Production requires explicit `https://` origins (no wildcards, no paths, no credentials); unauthorized origins rejected with HTTP `403 CORS_ORIGIN_DENIED`. |
| **3. Missing API rate limiting** | **Resolved (single-instance)** | Added zero-dependency bounded sliding-window `createRateLimiter()` (`rate-limit.middleware.ts`) returning HTTP `429 RATE_LIMITED` + `Retry-After`. IP-based (socket IP, never spoofable `X-Forwarded-For`) on `/api/auth/signup` & `/api/auth/login` (`30/60s`) and `/api/eval/token` (`10/60s`); user-aware (`req.auth.id`) on order mutations (`30/60s`) and cart mutations (`60/60s`). |
| **4. Public `/api/eval/token`** | **Resolved** | Guarded by `createEvalEndpointGuard()` in `index.ts`. **Disabled by default in production** (`403 EVAL_ENDPOINT_DISABLED`) unless both `ENABLE_EVAL_TOKEN_API=true` AND `EVAL_TOKEN_API_KEY` (`>= 24 chars`, `timingSafeEqual`) are explicitly set. Local dev/test workflows remain intact unless explicitly disabled. |

Additional baseline hardening applied: `app.disable("x-powered-by")`, `securityHeadersMiddleware` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`), and `express.json({ limit: "1mb" })`.

### Remaining Non-P0 Security / Scaling Risks
- **Local dev `AUTH_TOKEN_SECRET`:** Still unset in local `.env` intentionally (not modified); must be supplied in production secret manager.
- **Single-instance in-memory stores:** Both assistant `session-store.ts` and Commerce API `rate-limit.middleware.ts` are in-memory; migrate to Redis/PostgreSQL before multi-instance horizontal scaling.
- **No cloud deployment verification:** Security headers, TLS cookies (`Secure`), and reverse-proxy configuration have not yet been verified on a live public HTTPS host.

*(No secrets, API keys, tokens, or connection strings are included in this document.)*
