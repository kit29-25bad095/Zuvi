import assert from "node:assert/strict";
import {
  CommerceApiError,
  createCommerceApiClient,
} from "../../services/mcp-server/src/client/commerce-api.client.js";

const BASE_URL = "http://localhost:4000";
const SAMPLE_JWT =
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ1c2VyLTEyMyIsImVtYWlsIjoidGVzdEBleGFtcGxlLmNvbSJ9.signatureValueHere123";

const EXPECTED_TESTS = 21;
let passed = 0;
let completed = false;

process.on("beforeExit", () => {
  if (!completed || passed !== EXPECTED_TESTS) {
    console.error(
      `INCOMPLETE TEST RUN: completed=${completed} passed=${passed}/${EXPECTED_TESTS}`
    );
    process.exitCode = 1;
  }
});

async function test(name: string, fn: () => Promise<void> | void): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function jsonResponse(
  body: unknown,
  init: ResponseInit = {}
): Response {
  const headers = new Headers(init.headers);
  if (!headers.has("content-type")) {
    headers.set("content-type", "application/json; charset=utf-8");
  }
  return new Response(JSON.stringify(body), { ...init, headers });
}

async function main(): Promise<void> {
await test("1. Public GET request omits Authorization even if client has token", async () => {
  let capturedUrl = "";
  let capturedAuth: string | null = "unexpected";
  let capturedRedirect: RequestRedirect | undefined;

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${SAMPLE_JWT}`,
    fetchImpl: async (input, init) => {
      capturedUrl = String(input);
      capturedAuth = new Headers(init?.headers).get("authorization");
      capturedRedirect = init?.redirect;
      return jsonResponse({ success: true, restaurants: [] });
    },
  });

  const data = await client.request<{ success: boolean; restaurants: unknown[] }>(
    "/api/restaurants"
  );
  assert.equal(capturedUrl, "http://localhost:4000/api/restaurants");
  assert.equal(capturedAuth, null);
  assert.equal(capturedRedirect, "error");
  assert.equal(data.success, true);
});

await test("2. Authenticated request forwards Bearer token", async () => {
  let capturedAuth: string | null = null;
  let capturedMethod: string | undefined;
  let capturedBody: string | undefined;

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${SAMPLE_JWT}`,
    fetchImpl: async (_input, init) => {
      capturedAuth = new Headers(init?.headers).get("authorization");
      capturedMethod = init?.method;
      capturedBody = typeof init?.body === "string" ? init.body : undefined;
      return jsonResponse({ success: true, item: { id: "item-1" } }, { status: 201 });
    },
  });

  const data = await client.request<{ success: boolean; item: { id: string } }>(
    "/api/cart/items",
    {
      method: "POST",
      requiresAuth: true,
      body: { dishId: "D0001", quantity: 2 },
    }
  );
  assert.equal(capturedMethod, "POST");
  assert.equal(capturedAuth, `Bearer ${SAMPLE_JWT}`);
  assert.equal(capturedBody, JSON.stringify({ dishId: "D0001", quantity: 2 }));
  assert.equal(data.item.id, "item-1");
});

await test("3. Missing or malformed Bearer token fails fast with AUTH_MISSING_TOKEN", async () => {
  let fetchCalled = false;
  const mockFetch: typeof fetch = async () => {
    fetchCalled = true;
    return jsonResponse({ success: true });
  };

  for (const authHeader of [undefined, "", "   ", "Bearer", "Bearer   ", "Basic abc123", "Bearer a b"]) {
    const client = createCommerceApiClient({
      baseUrl: BASE_URL,
      authorization: authHeader,
      fetchImpl: mockFetch,
    });

    await assert.rejects(
      () => client.request("/api/cart", { requiresAuth: true }),
      (error: unknown) => {
        assert.ok(error instanceof CommerceApiError);
        assert.equal(error.status, 401);
        assert.equal(error.code, "AUTH_MISSING_TOKEN");
        return true;
      }
    );
  }

  assert.equal(fetchCalled, false);
});

await test("4. Query parameters are safely encoded and undefined values omitted", async () => {
  let capturedUrl = "";

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async (input) => {
      capturedUrl = String(input);
      return jsonResponse({ success: true, restaurants: [] });
    },
  });

  await client.request("/api/restaurants", {
    query: {
      city: "New Delhi",
      q: "chai & samosa",
      minRating: 4.2,
      isOpen: true,
      cuisine: undefined,
    },
  });

  const parsed = new URL(capturedUrl);
  assert.equal(parsed.origin, "http://localhost:4000");
  assert.equal(parsed.pathname, "/api/restaurants");
  assert.equal(parsed.searchParams.get("city"), "New Delhi");
  assert.equal(parsed.searchParams.get("q"), "chai & samosa");
  assert.equal(parsed.searchParams.get("minRating"), "4.2");
  assert.equal(parsed.searchParams.get("isOpen"), "true");
  assert.equal(parsed.searchParams.has("cuisine"), false);
});

await test("5. Rejects absolute URLs, protocol-relative URLs, non-/api paths, and traversal", async () => {
  let fetchCalled = false;
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => {
      fetchCalled = true;
      return jsonResponse({ success: true });
    },
  });

  const badPaths = [
    "https://evil.example/api/restaurants",
    "http://evil.example/api/restaurants",
    "//evil.example/api/restaurants",
    "/health",
    "/api/../health",
    "/api/restaurants/%2e%2e/health",
    "/api/restaurants/..%2fadmin",
    "/api/restaurants?city=Chennai",
    "/api/restaurants#frag",
    "/api/restaurants\\admin",
  ];

  for (const path of badPaths) {
    await assert.rejects(
      () => client.request(path),
      (error: unknown) => {
        assert.ok(error instanceof CommerceApiError);
        assert.equal(error.code, "UPSTREAM_INVALID_REQUEST");
        return true;
      },
      `Expected rejection for path: ${path}`
    );
  }

  assert.equal(fetchCalled, false);
});

await test("6. Redirect rejection is handled safely without exposing target URL", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${SAMPLE_JWT}`,
    fetchImpl: async (_input, init) => {
      assert.equal(init?.redirect, "error");
      const err = new TypeError("fetch failed");
      (err as { cause?: Error }).cause = new Error(
        `Unexpected redirect to https://evil.example/steal?token=${SAMPLE_JWT}`
      );
      throw err;
    },
  });

  await assert.rejects(
    () => client.request("/api/cart", { requiresAuth: true }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 502);
      assert.equal(error.code, "UPSTREAM_INVALID_RESPONSE");
      assert.ok(!error.message.includes("evil.example"));
      assert.ok(!error.message.includes(SAMPLE_JWT));
      return true;
    }
  );
});

await test("7. Successful JSON response is parsed and returned", async () => {
  const client = createCommerceApiClient({
    baseUrl: `${BASE_URL}/`,
    fetchImpl: async () =>
      jsonResponse({
        success: true,
        restaurant: { id: "R001", name: "Spice Hub" },
      }),
  });

  const result = await client.request<{
    success: boolean;
    restaurant: { id: string; name: string };
  }>("/api/restaurants/R001");

  assert.deepEqual(result, {
    success: true,
    restaurant: { id: "R001", name: "Spice Hub" },
  });
});

await test("8. Empty 2xx response returns undefined and empty error response throws UPSTREAM_NON_JSON_ERROR", async () => {
  const okClient = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => new Response(null, { status: 204 }),
  });
  const okResult = await okClient.request("/api/cart", { method: "DELETE" });
  assert.equal(okResult, undefined);

  const errClient = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => new Response(null, { status: 502 }),
  });
  await assert.rejects(
    () => errClient.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 502);
      assert.equal(error.code, "UPSTREAM_NON_JSON_ERROR");
      return true;
    }
  );
});

await test("9. Invalid JSON and non-JSON responses fail safely without leaking raw HTML", async () => {
  const invalidJsonClient = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      new Response("{not-json", {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
  });
  await assert.rejects(
    () => invalidJsonClient.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.code, "UPSTREAM_INVALID_RESPONSE");
      assert.ok(!error.message.includes("{not-json"));
      return true;
    }
  );

  const htmlErrorClient = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      new Response("<html><body>SECRET STACK TRACE</body></html>", {
        status: 500,
        headers: { "content-type": "text/html" },
      }),
  });
  await assert.rejects(
    () => htmlErrorClient.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 500);
      assert.equal(error.code, "UPSTREAM_NON_JSON_ERROR");
      assert.ok(!error.message.includes("SECRET STACK TRACE"));
      assert.ok(!error.message.includes("<html"));
      return true;
    }
  );
});

await test("10. Upstream structured error preserves status, code, message, and bounded details", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      jsonResponse(
        {
          success: false,
          error: "INVALID_QUANTITY",
          message: "Invalid cart item payload",
          details: Array.from({ length: 25 }, (_, i) => ({
            field: `quantity_${i}`,
            message: `Must be positive ${i}`,
          })),
        },
        { status: 400 }
      ),
  });

  await assert.rejects(
    () => client.request("/api/cart/items", { method: "POST", body: { quantity: 0 } }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "INVALID_QUANTITY");
      assert.equal(error.message, "Invalid cart item payload");
      assert.equal(error.details?.length, 20);
      return true;
    }
  );
});

await test("11. HTTP 200 response with success: false is treated as failure", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      jsonResponse(
        {
          success: false,
          error: "BUDGET_EXCEEDED",
          message: "Order total exceeds budget",
        },
        { status: 200 }
      ),
  });

  await assert.rejects(
    () => client.request("/api/orders/preview", { method: "POST", body: {} }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 200);
      assert.equal(error.code, "BUDGET_EXCEEDED");
      assert.equal(error.message, "Order total exceeds budget");
      return true;
    }
  );
});

await test("12. Timeout aborts slow upstream request with UPSTREAM_TIMEOUT", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    defaultTimeoutMs: 30,
    fetchImpl: async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  });

  await assert.rejects(
    () => client.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 504);
      assert.equal(error.code, "UPSTREAM_TIMEOUT");
      return true;
    }
  );
});

await test("13. Caller AbortSignal cancellation returns REQUEST_ABORTED", async () => {
  const caller = new AbortController();
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          reject(new DOMException("Aborted", "AbortError"));
        });
      }),
  });

  setTimeout(() => caller.abort(), 15);

  await assert.rejects(
    () => client.request("/api/restaurants", { signal: caller.signal }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 499);
      assert.equal(error.code, "REQUEST_ABORTED");
      return true;
    }
  );
});

await test("14. Network failure maps to UPSTREAM_UNAVAILABLE", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => {
      throw new TypeError(`fetch failed for http://localhost:4000/api/cart?token=${SAMPLE_JWT}`);
    },
  });

  await assert.rejects(
    () => client.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 503);
      assert.equal(error.code, "UPSTREAM_UNAVAILABLE");
      assert.ok(!error.message.includes(SAMPLE_JWT));
      return true;
    }
  );
});

await test("15. Sensitive tokens, Basic creds, JWTs, URL-encoded Bearer, colon auth, and query secrets are redacted", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      jsonResponse(
        {
          success: false,
          error: "AUTH_INVALID_TOKEN",
          message: `Failed Bearer ${SAMPLE_JWT} and Bearer%20encodedSecretToken and Basic dXNlcjpwYXNz and ${SAMPLE_JWT} ?token=supersecret123`,
          details: [
            {
              field: "header",
              message: `Bad authorization=Bearer ${SAMPLE_JWT} authorization: colonSecretValue\nnextline`,
            },
          ],
        },
        { status: 401 }
      ),
  });

  await assert.rejects(
    () => client.request("/api/cart"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.ok(!error.message.includes(SAMPLE_JWT));
      assert.ok(!error.message.includes("encodedSecretToken"));
      assert.ok(!error.message.includes("dXNlcjpwYXNz"));
      assert.ok(!error.message.includes("supersecret123"));
      assert.ok(!error.details?.[0]?.message.includes(SAMPLE_JWT));
      assert.ok(!error.details?.[0]?.message.includes("colonSecretValue"));
      assert.ok(!error.details?.[0]?.message.includes("\n"));
      return true;
    }
  );
});

await test("16. Timeout during response-body reading throws UPSTREAM_TIMEOUT", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    defaultTimeoutMs: 30,
    fetchImpl: async (_input, init) => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener("abort", () => {
            controller.error(new DOMException("Aborted", "AbortError"));
          });
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    },
  });

  await assert.rejects(
    () => client.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 504);
      assert.equal(error.code, "UPSTREAM_TIMEOUT");
      return true;
    }
  );
});

await test("17. Already-aborted caller signal fails fast with REQUEST_ABORTED without calling fetch", async () => {
  let fetchCalled = false;
  const caller = new AbortController();
  caller.abort();

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => {
      fetchCalled = true;
      return jsonResponse({ success: true });
    },
  });

  await assert.rejects(
    () => client.request("/api/restaurants", { signal: caller.signal }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 499);
      assert.equal(error.code, "REQUEST_ABORTED");
      return true;
    }
  );

  assert.equal(fetchCalled, false);
});

await test("18. Two concurrent clients with different Bearer tokens remain isolated", async () => {
  const tokenA = "token-user-alpha-1111";
  const tokenB = "token-user-beta-2222";
  const seenAuths: Record<string, string | null> = {};

  const sharedFetch: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    const userTag = url.searchParams.get("user") ?? "unknown";
    const delayMs = userTag === "A" ? 30 : 5;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
    seenAuths[userTag] = new Headers(init?.headers).get("authorization");
    return jsonResponse({ success: true, user: userTag });
  };

  const clientA = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${tokenA}`,
    fetchImpl: sharedFetch,
  });
  const clientB = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${tokenB}`,
    fetchImpl: sharedFetch,
  });

  const [resA, resB] = await Promise.all([
    clientA.request<{ success: boolean; user: string }>("/api/cart", {
      requiresAuth: true,
      query: { user: "A" },
    }),
    clientB.request<{ success: boolean; user: string }>("/api/cart", {
      requiresAuth: true,
      query: { user: "B" },
    }),
  ]);

  assert.equal(resA.user, "A");
  assert.equal(resB.user, "B");
  assert.equal(seenAuths.A, `Bearer ${tokenA}`);
  assert.equal(seenAuths.B, `Bearer ${tokenB}`);
});

await test("19. Non-JSON 200 response throws UPSTREAM_INVALID_RESPONSE without leaking body", async () => {
  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () =>
      new Response("<html><body>INTERNAL BANNER</body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      }),
  });

  await assert.rejects(
    () => client.request("/api/restaurants"),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 200);
      assert.equal(error.code, "UPSTREAM_INVALID_RESPONSE");
      assert.ok(!error.message.includes("INTERNAL BANNER"));
      assert.ok(!error.message.includes("<html"));
      return true;
    }
  );
});

await test("20. PUT/PATCH JSON serialization and DELETE request handling work as expected", async () => {
  const recorded: Array<{ method?: string; contentType: string | null; body?: string }> = [];

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    authorization: `Bearer ${SAMPLE_JWT}`,
    fetchImpl: async (_input, init) => {
      recorded.push({
        method: init?.method,
        contentType: new Headers(init?.headers).get("content-type"),
        body: typeof init?.body === "string" ? init.body : undefined,
      });
      return jsonResponse({ success: true });
    },
  });

  await client.request("/api/constraints", {
    method: "PUT",
    requiresAuth: true,
    body: { maxDeliveryMinutes: 30 },
  });
  await client.request("/api/cart/items/item-1", {
    method: "PATCH",
    requiresAuth: true,
    body: { quantity: 3 },
  });
  await client.request("/api/cart/items/item-1", {
    method: "DELETE",
    requiresAuth: true,
  });

  assert.deepEqual(recorded, [
    {
      method: "PUT",
      contentType: "application/json",
      body: JSON.stringify({ maxDeliveryMinutes: 30 }),
    },
    {
      method: "PATCH",
      contentType: "application/json",
      body: JSON.stringify({ quantity: 3 }),
    },
    {
      method: "DELETE",
      contentType: null,
      body: undefined,
    },
  ]);
});

await test("21. Non-serializable request body throws CommerceApiError before calling fetch", async () => {
  let fetchCalled = false;
  const circular: Record<string, unknown> = {};
  circular.self = circular;

  const client = createCommerceApiClient({
    baseUrl: BASE_URL,
    fetchImpl: async () => {
      fetchCalled = true;
      return jsonResponse({ success: true });
    },
  });

  await assert.rejects(
    () => client.request("/api/cart/items", { method: "POST", body: circular }),
    (error: unknown) => {
      assert.ok(error instanceof CommerceApiError);
      assert.equal(error.status, 400);
      assert.equal(error.code, "UPSTREAM_INVALID_REQUEST");
      return true;
    }
  );

  assert.equal(fetchCalled, false);
});

assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
completed = true;
console.log(`COMMERCE_API_CLIENT_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
