import assert from "node:assert/strict";
import type { Request, Response } from "express";
import {
  createEvalEndpointGuard,
  createStrictCorsMiddleware,
  parseAllowedOrigins,
  parseTrustProxy,
  resolveEvalEndpointConfig,
  securityHeadersMiddleware,
  validateAuthTokenSecret,
} from "../../services/commerce-api/src/config/security.ts";
import {
  createRateLimiter,
  getSafeClientIp,
} from "../../services/commerce-api/src/middleware/rate-limit.middleware.ts";
import {
  createAccessToken,
  verifyAccessToken,
} from "../../services/commerce-api/src/utils/token.ts";
import { parseEvalTokenRequest } from "../../services/commerce-api/src/utils/eval-request.ts";

let total = 0;
let passed = 0;
let finished = false;

process.on("beforeExit", () => {
  if (!finished || passed !== total || total === 0) {
    console.error(`[phase681-p0-security] INCOMPLETE: passed=${passed}/${total}`);
    process.exitCode = 1;
  }
});

function test(name: string, fn: () => void) {
  total += 1;
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

function mockRes() {
  const headers = new Map<string, string>();
  const state: { statusCode: number; body: unknown; ended: boolean; vary: string[] } = {
    statusCode: 200,
    body: undefined,
    ended: false,
    vary: [],
  };
  const res = {
    setHeader(k: string, v: string) {
      headers.set(k.toLowerCase(), String(v));
      return res;
    },
    getHeader(k: string) {
      return headers.get(k.toLowerCase());
    },
    vary(v: string) {
      state.vary.push(v);
      return res;
    },
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      state.body = payload;
      state.ended = true;
      return res;
    },
    end() {
      state.ended = true;
      return res;
    },
  };
  return { res: res as unknown as Response, headers, state };
}

function mockReq(opts: {
  method?: string;
  headers?: Record<string, string>;
  remoteAddress?: string;
  authId?: string;
}): Request {
  const lowerHeaders = new Map<string, string>();
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    lowerHeaders.set(k.toLowerCase(), v);
  }
  return {
    method: opts.method ?? "POST",
    headers: Object.fromEntries(lowerHeaders.entries()),
    get(name: string) {
      return lowerHeaders.get(name.toLowerCase());
    },
    socket: { remoteAddress: opts.remoteAddress ?? "127.0.0.1" },
    ip: opts.remoteAddress ?? "127.0.0.1",
    ...(opts.authId ? { auth: { id: opts.authId, email: "u@example.com" } } : {}),
  } as unknown as Request;
}

console.log("Running Phase 6.8.1 P0 Production Security Hardening tests...");

test("1. validateAuthTokenSecret enforces strong persistent secret in production", () => {
  assert.throws(() => validateAuthTokenSecret("production", undefined), /required in production/);
  assert.throws(() => validateAuthTokenSecret("production", "short-secret"), /at least 32/);
  assert.throws(() => validateAuthTokenSecret("production", "changeme-".repeat(5)), /weak or placeholder/);
  assert.throws(() => validateAuthTokenSecret("production", "a".repeat(40)), /weak or placeholder/);
  const ok = validateAuthTokenSecret("production", "x9K2mP7qR4sT8vW1yZ5bC3dF6gH0jL2n");
  assert.equal(ok.configured, true);
  assert.equal(ok.usingEphemeralDevFallback, false);
});

test("2. validateAuthTokenSecret preserves ephemeral fallback in development", () => {
  const dev = validateAuthTokenSecret("development", undefined);
  assert.equal(dev.configured, false);
  assert.equal(dev.usingEphemeralDevFallback, true);
});

test("3. parseAllowedOrigins enforces explicit HTTPS allowlist in production", () => {
  assert.throws(() => parseAllowedOrigins(undefined, "production"), /required in production/);
  assert.throws(() => parseAllowedOrigins("*", "production"), /wildcard/);
  assert.throws(() => parseAllowedOrigins("http://app.example.com", "production"), /https:\/\//);
  assert.throws(() => parseAllowedOrigins("https://app.example.com/api", "production"), /bare origins/);
  assert.throws(() => parseAllowedOrigins("https://user:pass@app.example.com", "production"), /bare origins/);
  const prod = parseAllowedOrigins("https://app.example.com, https://admin.example.com", "production");
  assert.deepEqual([...prod], ["https://app.example.com", "https://admin.example.com"]);
  const dev = parseAllowedOrigins(undefined, "development");
  assert.deepEqual([...dev], ["http://localhost:3000", "http://127.0.0.1:3000"]);
});

test("4. Strict CORS middleware allows listed origin, handles preflight, denies unauthorized origin", () => {
  const mw = createStrictCorsMiddleware(["https://app.example.com"]);

  // No Origin (server-to-server BFF/MCP) -> allowed
  let nextCalled = false;
  mw(mockReq({ headers: {} }), mockRes().res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);

  // Allowed Origin preflight -> 204 exact origin, never wildcard
  const okPre = mockRes();
  mw(mockReq({ method: "OPTIONS", headers: { origin: "https://app.example.com" } }), okPre.res, () => {});
  assert.equal(okPre.state.statusCode, 204);
  assert.equal(okPre.headers.get("access-control-allow-origin"), "https://app.example.com");
  assert.equal(okPre.headers.get("access-control-allow-credentials"), "true");
  assert.ok(okPre.state.vary.includes("Origin"));

  // Unauthorized Origin -> 403 CORS_ORIGIN_DENIED
  const bad = mockRes();
  let badNext = false;
  mw(mockReq({ headers: { origin: "https://evil.example.com" } }), bad.res, () => {
    badNext = true;
  });
  assert.equal(badNext, false);
  assert.equal(bad.state.statusCode, 403);
  assert.equal((bad.state.body as { error: string }).error, "CORS_ORIGIN_DENIED");
  assert.equal(bad.headers.get("access-control-allow-origin"), undefined);
});

test("5. Rate limiter enforces per-user & socket-IP limits with HTTP 429 and Retry-After", () => {
  let clock = 1_000;
  const limiter = createRateLimiter({
    name: "test-auth",
    windowMs: 10_000,
    maxRequests: 2,
    now: () => clock,
  });

  const run = (req: Request) => {
    const r = mockRes();
    let passedNext = false;
    limiter(req, r.res, () => {
      passedNext = true;
    });
    return { ...r, passedNext };
  };

  // Same socket IP, different spoofed X-Forwarded-For -> MUST share bucket
  assert.equal(run(mockReq({ remoteAddress: "10.0.0.1", headers: { "x-forwarded-for": "1.1.1.1" } })).passedNext, true);
  assert.equal(run(mockReq({ remoteAddress: "10.0.0.1", headers: { "x-forwarded-for": "2.2.2.2" } })).passedNext, true);
  const blocked = run(mockReq({ remoteAddress: "10.0.0.1", headers: { "x-forwarded-for": "3.3.3.3" } }));
  assert.equal(blocked.passedNext, false);
  assert.equal(blocked.state.statusCode, 429);
  assert.equal((blocked.state.body as { error: string }).error, "RATE_LIMITED");
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);

  // Different authenticated user gets separate bucket
  assert.equal(run(mockReq({ remoteAddress: "10.0.0.1", authId: "user-b" })).passedNext, true);

  // After window expires, bucket resets
  clock += 11_000;
  assert.equal(run(mockReq({ remoteAddress: "10.0.0.1" })).passedNext, true);
});

test("6. /api/eval/token is disabled in production by default and requires explicit flag + strong key", () => {
  assert.deepEqual(resolveEvalEndpointConfig("production", undefined, undefined), {
    enabled: false,
    apiKey: undefined,
  });
  assert.throws(() => resolveEvalEndpointConfig("production", "true", "short"), /minimum 24/);
  const prodEnabled = resolveEvalEndpointConfig("production", "true", "EvalKey-Strong-1234567890-ABCD");
  assert.equal(prodEnabled.enabled, true);
  assert.equal(resolveEvalEndpointConfig("development", "false", undefined).enabled, false);
  assert.equal(resolveEvalEndpointConfig("development", undefined, undefined).enabled, true);

  // Disabled guard -> 403
  const disabledGuard = createEvalEndpointGuard({ evalEndpointEnabled: false, evalApiKey: undefined });
  const rDis = mockRes();
  disabledGuard(mockReq({}), rDis.res, () => {});
  assert.equal(rDis.state.statusCode, 403);
  assert.equal((rDis.state.body as { error: string }).error, "EVAL_ENDPOINT_DISABLED");

  // Key-protected guard -> 401 missing, 403 wrong, next() valid
  const keyGuard = createEvalEndpointGuard({
    evalEndpointEnabled: true,
    evalApiKey: "EvalKey-Strong-1234567890-ABCD",
  });
  const rMiss = mockRes();
  keyGuard(mockReq({}), rMiss.res, () => {});
  assert.equal(rMiss.state.statusCode, 401);

  const rWrong = mockRes();
  keyGuard(mockReq({ headers: { "x-eval-api-key": "wrong-key" } }), rWrong.res, () => {});
  assert.equal(rWrong.state.statusCode, 403);

  let okNext = false;
  keyGuard(mockReq({ headers: { "x-eval-api-key": "EvalKey-Strong-1234567890-ABCD" } }), mockRes().res, () => {
    okNext = true;
  });
  assert.equal(okNext, true);
});

test("7. securityHeadersMiddleware sets nosniff, DENY frame options, and no-referrer", () => {
  const r = mockRes();
  let nextCalled = false;
  securityHeadersMiddleware(mockReq({}), r.res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.headers.get("referrer-policy"), "no-referrer");
});

test("8. parseTrustProxy rejects unsafe 'true' and accepts only bounded hops or presets", () => {
  assert.equal(parseTrustProxy(undefined), false);
  assert.equal(parseTrustProxy("false"), false);
  assert.equal(parseTrustProxy("0"), false);
  assert.throws(() => parseTrustProxy("true"), /disallowed/);
  assert.throws(() => parseTrustProxy("99"), /between 1 and 10/);
  assert.throws(() => parseTrustProxy("anywhere"), /Invalid TRUST_PROXY/);
  assert.equal(parseTrustProxy("1"), 1);
  assert.equal(parseTrustProxy("2"), 2);
  assert.equal(parseTrustProxy("loopback"), "loopback");
  assert.equal(parseTrustProxy("uniquelocal"), "uniquelocal");

  const untrustedReq = {
    app: { get: () => false },
    socket: { remoteAddress: "10.0.0.9" },
    ip: "1.2.3.4",
  } as unknown as Request;
  assert.equal(getSafeClientIp(untrustedReq), "10.0.0.9");

  const trustedReq = {
    app: { get: () => 1 },
    socket: { remoteAddress: "10.0.0.9" },
    ip: "203.0.113.42",
  } as unknown as Request;
  assert.equal(getSafeClientIp(trustedReq), "203.0.113.42");
});

test("9. Persistent AUTH_TOKEN_SECRET produces verifiable stable tokens across calls", () => {
  const prevSecret = process.env.AUTH_TOKEN_SECRET;
  const prevEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    process.env.AUTH_TOKEN_SECRET = "Z9x8C7v6B5n4M3k2J1h0G9f8D7s6A5p4";
    const { token, expiresIn } = createAccessToken({ id: "u-123", email: "test@example.com" });
    assert.equal(expiresIn, 86400);
    const decoded = verifyAccessToken(token);
    assert.equal(decoded.sub, "u-123");
    assert.equal(decoded.email, "test@example.com");

    // Token signed under secret A must FAIL under secret B (proves real cryptographic binding)
    process.env.AUTH_TOKEN_SECRET = "Q1w2E3r4T5y6U7i8O9p0A1s2D3f4G5h6";
    assert.throws(() => verifyAccessToken(token), /Invalid token signature/);
  } finally {
    if (prevSecret === undefined) delete process.env.AUTH_TOKEN_SECRET;
    else process.env.AUTH_TOKEN_SECRET = prevSecret;
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
  }
});

test("10. parseEvalTokenRequest accepts nested official profile contract and legacy flat shape strictly", () => {
  // Official Twiggy Genie nested contract
  const nested = parseEvalTokenRequest({
    profile: {
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    },
  });
  assert.equal(nested.success, true);
  if (nested.success) {
    assert.deepEqual(nested.data, {
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      budget: 500,
    });
  }

  // Nested with omitted optional allergens/budget
  const nestedMinimal = parseEvalTokenRequest({
    profile: { diet: "jain", city: "Pune" },
  });
  assert.equal(nestedMinimal.success, true);
  if (nestedMinimal.success) {
    assert.deepEqual(nestedMinimal.data, {
      diet: "jain",
      allergens: [],
      city: "Pune",
    });
  }

  // Legacy flat contract preserved
  const flat = parseEvalTokenRequest({
    diet: "eggetarian",
    allergens: ["peanut"],
    city: "Mumbai",
    budget: 800,
  });
  assert.equal(flat.success, true);
  if (flat.success) {
    assert.deepEqual(flat.data, {
      diet: "eggetarian",
      allergens: ["peanut"],
      city: "Mumbai",
      budget: 800,
    });
  }

  // Reject extra/privileged fields on both shapes
  assert.equal(
    parseEvalTokenRequest({
      profile: { diet: "veg", allergens: [], city: "Bengaluru", isAdmin: true },
    }).success,
    false,
  );
  assert.equal(
    parseEvalTokenRequest({
      profile: { diet: "veg", allergens: [], city: "Bengaluru" },
      userId: "victim-id",
    }).success,
    false,
  );
  assert.equal(
    parseEvalTokenRequest({
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
      role: "admin",
    }).success,
    false,
  );
  assert.equal(parseEvalTokenRequest(null).success, false);
  assert.equal(parseEvalTokenRequest([]).success, false);
  assert.equal(parseEvalTokenRequest({ profile: { diet: "vegan", city: "Delhi" } }).success, false);
});

finished = true;
console.log(`\nALL PASSED: ${passed}/${total} phase681-p0-security tests.`);
