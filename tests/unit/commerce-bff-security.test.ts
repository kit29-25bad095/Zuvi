import assert from "node:assert/strict";
import {
  buildApiUrl,
  CommerceBffError,
  sanitizeBffMessage,
  validateApiPath,
} from "../../apps/genie-web/src/lib/commerce-bff.ts";

const BASE_URL = "http://localhost:4000";

let totalTests = 0;
let passedTests = 0;
let suiteFinished = false;

process.on("beforeExit", () => {
  if (!suiteFinished || passedTests !== totalTests || totalTests === 0) {
    console.error(
      `[commerce-bff-security] INCOMPLETE: passed=${passedTests}/${totalTests} finished=${suiteFinished}`
    );
    process.exitCode = 1;
  }
});

async function runTest(name: string, fn: () => void | Promise<void>) {
  totalTests += 1;
  try {
    await fn();
    passedTests += 1;
    console.log(`  PASS  ${name}`);
  } catch (error) {
    console.error(`  FAIL  ${name}`);
    console.error(error);
    process.exitCode = 1;
    throw error;
  }
}

function assertRejectedPath(badPath: string, label: string) {
  assert.throws(
    () => validateApiPath(badPath),
    (err: unknown) =>
      err instanceof CommerceBffError &&
      err.status === 400 &&
      err.code === "INVALID_API_PATH",
    `Expected validateApiPath to reject ${label}: ${JSON.stringify(badPath)}`
  );
  assert.throws(
    () => buildApiUrl(BASE_URL, badPath),
    (err: unknown) =>
      err instanceof CommerceBffError &&
      err.status === 400 &&
      err.code === "INVALID_API_PATH",
    `Expected buildApiUrl to reject ${label}: ${JSON.stringify(badPath)}`
  );
}

async function main() {
  console.log("Running Genie Web BFF security tests...");

  await runTest("allows valid normalized Commerce API paths", () => {
    const allowed = [
      "/api/auth/signup",
      "/api/auth/login",
      "/api/auth/me",
      "/api/profile",
      "/api/addresses",
      "/api/addresses/123e4567-e89b-12d3-a456-426614174000",
      "/api/addresses/123e4567-e89b-12d3-a456-426614174000/default",
      "/api/constraints",
      "/api/constraints/restrictions",
      "/api/constraints/restrictions/rst_1a2b3c4d",
      "/api/constraints/conflicts/resolve",
      "/api/restaurants",
      "/api/restaurants/R001/menu",
      "/api/dishes/D0001",
      "/api/cart",
      "/api/cart/items",
      "/api/orders/preview",
      "/api/orders/confirm",
      "/api/orders/123e4567-e89b-12d3-a456-426614174000/track",
      "/api/orders/123e4567-e89b-12d3-a456-426614174000/cancel",
      "/api/assurance/passports",
    ];
    for (const path of allowed) {
      assert.equal(validateApiPath(path), path);
      const built = buildApiUrl(BASE_URL, path);
      assert.equal(built.origin, BASE_URL);
      assert.equal(built.pathname, path);
      assert.equal(built.search, "");
      assert.equal(built.hash, "");
    }
  });

  await runTest("rejects raw dot and double-dot path traversal", () => {
    const cases = [
      "/api/../health",
      "/api/restaurants/../../etc/passwd",
      "/api/profile/.",
      "/api/profile/..",
      "/api/restaurants/R001/./menu",
      "/api/restaurants/R001/../R002",
      "/api/..",
      "/api/.",
      "/api/auth/login/.. ",
    ];
    for (const bad of cases) {
      assertRejectedPath(bad, "raw traversal");
    }
  });

  await runTest("rejects percent-encoded and double-encoded traversal", () => {
    const cases = [
      "/api/%2e%2e/health",
      "/api/%2E%2E/admin",
      "/api/restaurants/%2e%2e/%2e%2e/secret",
      "/api/restaurants/%252e%252e/health",
      "/api/restaurants/%25252e%25252e/health",
      "/api/restaurants/R001%2f..%2fR002",
      "/api/restaurants/R001%2Fmenu",
      "/api/restaurants%5c..%5chealth",
      "/api/restaurants%5C..%5Chealth",
      "/api/restaurants/R001%00menu",
      "/api/restaurants/R001%3fadmin=1",
      "/api/restaurants/R001%23frag",
      "/api/restaurants/R001%20menu",
      "/api/restaurants/%ZZ",
      "/api/restaurants/R001%2e",
    ];
    for (const bad of cases) {
      assertRejectedPath(bad, "encoded traversal/malformed percent");
    }
  });

  await runTest("rejects absolute URLs, protocol-relative URLs, and external hosts", () => {
    const cases = [
      "http://evil.example/api/profile",
      "https://evil.example/api/profile",
      "//evil.example/api/profile",
      "///evil.example/api/profile",
      "javascript:alert(1)",
      "file:///etc/passwd",
      "/api//evil.example/profile",
      "/api/profile@evil.example",
      "/api/https://evil.example",
      "http://localhost:4000/api/profile",
    ];
    for (const bad of cases) {
      assertRejectedPath(bad, "absolute/external URL");
    }
  });

  await runTest("rejects backslashes, query/hash smuggling, semicolons, and control chars", () => {
    const cases = [
      "/api\\profile",
      "/api/profile\\..\\health",
      "/api/profile?foo=bar",
      "/api/profile#fragment",
      "/api/profile;jsessionid=abc",
      "/api/profile\r\nX-Injected: 1",
      "/api/profile\n",
      "/api/profile\t",
      " /api/profile",
      "/api/profile ",
      "/api/profile/",
      "",
      "/api/",
      "/health",
      "/admin/users",
    ];
    for (const bad of cases) {
      assertRejectedPath(bad, "malformed path");
    }
  });

  await runTest("rejects disallowed API prefixes including eval and unknown roots", () => {
    const cases = [
      "/api/eval/token",
      "/api/internal/secrets",
      "/api/debug",
      "/api/admin",
      "/api/v2/profile",
      "/api/restaurants_evil",
    ];
    for (const bad of cases) {
      assertRejectedPath(bad, "disallowed prefix");
    }
  });

  await runTest("rejects excessively long paths", () => {
    const longPath = `/api/restaurants/${"a".repeat(260)}`;
    assertRejectedPath(longPath, "overlong path");
  });

  await runTest("serializes query parameters safely via URLSearchParams", () => {
    const built = buildApiUrl(BASE_URL, "/api/restaurants", {
      city: "Bengaluru",
      q: "dosa & idli",
      minRating: 4,
      ignored: undefined,
    });
    assert.equal(built.origin, BASE_URL);
    assert.equal(built.pathname, "/api/restaurants");
    assert.equal(built.searchParams.get("city"), "Bengaluru");
    assert.equal(built.searchParams.get("q"), "dosa & idli");
    assert.equal(built.searchParams.get("minRating"), "4");
    assert.equal(built.searchParams.has("ignored"), false);
  });

  await runTest("rejects unsafe base URL configurations", () => {
    for (const badBase of [
      "ftp://localhost:4000",
      "http://user:pass@localhost:4000",
      "http://localhost:4000?x=1",
      "http://localhost:4000#hash",
      "not-a-url",
    ]) {
      assert.throws(
        () => buildApiUrl(badBase, "/api/profile"),
        (err: unknown) =>
          err instanceof CommerceBffError &&
          err.status === 500 &&
          err.code === "INVALID_BASE_URL",
        `Expected bad base URL to be rejected: ${badBase}`
      );
    }
  });

  await runTest("redacts Bearer tokens, JWTs, secrets, and control chars in error messages", () => {
    const sampleJwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abcDEF123456_xyz";
    const sanitized = sanitizeBffMessage(
      `Failed auth\r\nAuthorization: Bearer secret123 jwt=${sampleJwt} password=supersecret database_url=postgres://u:p@h/db`
    );
    assert.equal(sanitized.includes("secret123"), false);
    assert.equal(sanitized.includes("supersecret"), false);
    assert.equal(sanitized.includes("postgres://"), false);
    assert.equal(sanitized.includes("eyJhbGciOiJIUzI1NiJ9"), false);
    assert.equal(sanitized.includes("\r"), false);
    assert.equal(sanitized.includes("\n"), false);
    assert.equal(sanitized.includes("Bearer [REDACTED]"), true);
    assert.equal(sanitized.includes("[REDACTED_JWT]"), true);
    assert.equal(sanitized.includes("[REDACTED]"), true);

    const basicHeader = sanitizeBffMessage("Authorization: Basic dXNlcjpwYXNz");
    assert.equal(basicHeader.includes("dXNlcjpwYXNz"), false);
    assert.equal(basicHeader.includes("Basic [REDACTED]"), true);
  });

  await runTest("uses redirect error mode and rejects auth/redirect leakage", async () => {
    const { commerceBffRequest } = await import(
      "../../apps/genie-web/src/lib/commerce-bff.ts"
    );
    const originalFetch = globalThis.fetch;
    const originalCommerceUrl = process.env.COMMERCE_API_URL;
    let capturedRedirect: RequestRedirect | undefined;
    let capturedAuth: string | null = null;

    process.env.COMMERCE_API_URL = BASE_URL;
    globalThis.fetch = async (_input, init) => {
      capturedRedirect = init?.redirect;
      capturedAuth = new Headers(init?.headers).get("authorization");
      throw new TypeError("redirect mode is set to error");
    };

    try {
      await assert.rejects(
        () =>
          commerceBffRequest("/api/restaurants", {
            requiresAuth: false,
          }),
        (err: unknown) =>
          err instanceof CommerceBffError &&
          err.status === 503 &&
          err.code === "UPSTREAM_UNAVAILABLE" &&
          !err.message.includes("http") &&
          !err.message.includes("Bearer")
      );
      assert.equal(capturedRedirect, "error");
      assert.equal(capturedAuth, null);
    } finally {
      globalThis.fetch = originalFetch;
      if (originalCommerceUrl === undefined) {
        delete process.env.COMMERCE_API_URL;
      } else {
        process.env.COMMERCE_API_URL = originalCommerceUrl;
      }
    }
  });

  suiteFinished = true;
  console.log(`\nSUMMARY: ${passedTests}/${totalTests} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
