import assert from "node:assert/strict";
import { createMcpHandler } from "@modelcontextprotocol/server";
import {
  CommerceApiError,
  type CommerceApiClient,
} from "../../services/mcp-server/src/client/commerce-api.client.js";
import { createZuviMcpServerFactory } from "../../services/mcp-server/src/server/create-server.js";

const COMMERCE_API_URL = "http://localhost:4000";
const EXPECTED_TESTS = 5;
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

function makeJsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function makeMcpPingRequest(id: number, authorization?: string): Request {
  const headers = new Headers({
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  });
  if (authorization !== undefined) {
    headers.set("authorization", authorization);
  }
  return new Request("http://localhost:4100/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id,
      method: "ping",
      params: {},
    }),
  });
}

async function main(): Promise<void> {
  await test("1. Separate MCP requests receive separate CommerceApiClient instances", async () => {
    const capturedClients: CommerceApiClient[] = [];
    const factory = createZuviMcpServerFactory({
      commerceApiUrl: COMMERCE_API_URL,
      fetchImpl: async () => makeJsonResponse({ success: true }),
      registerToolsImpl: (_server, ctx) => {
        capturedClients.push(ctx.commerceApi);
      },
    });

    const handler = createMcpHandler(factory, { legacy: "stateless" });
    try {
      const res1 = await handler.fetch(makeMcpPingRequest(1, "Bearer token-one"));
      const res2 = await handler.fetch(makeMcpPingRequest(2, "Bearer token-two"));
      assert.equal(res1.status, 200);
      assert.equal(res2.status, 200);
      assert.equal(capturedClients.length, 2);
      assert.notStrictEqual(capturedClients[0], capturedClients[1]);
    } finally {
      await handler.close();
    }
  });

  await test("2. Concurrent MCP requests isolate Authorization headers without cross-user leakage", async () => {
    const captured: CommerceApiClient[] = [];
    const seenAuthByUser: Record<string, string | null> = {};

    const sharedFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const user = url.searchParams.get("user") ?? "unknown";
      await new Promise((resolve) => setTimeout(resolve, user === "alice" ? 30 : 5));
      seenAuthByUser[user] = new Headers(init?.headers).get("authorization");
      return makeJsonResponse({ success: true, user });
    };

    const factory = createZuviMcpServerFactory({
      commerceApiUrl: COMMERCE_API_URL,
      fetchImpl: sharedFetch,
      registerToolsImpl: (_server, ctx) => {
        captured.push(ctx.commerceApi);
      },
    });

    const handler = createMcpHandler(factory, { legacy: "stateless" });
    try {
      const [res1, res2] = await Promise.all([
        handler.fetch(makeMcpPingRequest(1, "Bearer alice-token-111")),
        handler.fetch(makeMcpPingRequest(2, "Bearer bob-token-222")),
      ]);

      assert.equal(res1.status, 200);
      assert.equal(res2.status, 200);
      assert.equal(captured.length, 2);
      assert.notStrictEqual(captured[0], captured[1]);

      const [aliceRes, bobRes] = await Promise.all([
        captured[0].request<{ success: boolean; user: string }>("/api/cart", {
          requiresAuth: true,
          query: { user: "alice" },
        }),
        captured[1].request<{ success: boolean; user: string }>("/api/cart", {
          requiresAuth: true,
          query: { user: "bob" },
        }),
      ]);

      assert.equal(aliceRes.user, "alice");
      assert.equal(bobRes.user, "bob");
      assert.equal(seenAuthByUser.alice, "Bearer alice-token-111");
      assert.equal(seenAuthByUser.bob, "Bearer bob-token-222");
    } finally {
      await handler.close();
    }
  });

  await test("3. Unauthenticated MCP request allows public GET and blocks requiresAuth without calling fetch", async () => {
    let capturedClient: CommerceApiClient | undefined;
    let fetchCalls = 0;
    let seenAuth: string | null = "unexpected";

    const factory = createZuviMcpServerFactory({
      commerceApiUrl: COMMERCE_API_URL,
      fetchImpl: async (_input, init) => {
        fetchCalls += 1;
        seenAuth = new Headers(init?.headers).get("authorization");
        return makeJsonResponse({ success: true, restaurants: [] });
      },
      registerToolsImpl: (_server, ctx) => {
        capturedClient = ctx.commerceApi;
      },
    });

    const handler = createMcpHandler(factory, { legacy: "stateless" });
    try {
      const res = await handler.fetch(makeMcpPingRequest(1));
      assert.equal(res.status, 200);
      assert.ok(capturedClient);

      const publicResult = await capturedClient.request<{ success: boolean }>(
        "/api/restaurants"
      );
      assert.equal(publicResult.success, true);
      assert.equal(fetchCalls, 1);
      assert.equal(seenAuth, null);

      await assert.rejects(
        () => capturedClient!.request("/api/cart", { requiresAuth: true }),
        (error: unknown) => {
          assert.ok(error instanceof CommerceApiError);
          assert.equal(error.status, 401);
          assert.equal(error.code, "AUTH_MISSING_TOKEN");
          return true;
        }
      );
      assert.equal(fetchCalls, 1);
    } finally {
      await handler.close();
    }
  });

  await test("4. Authenticated MCP request omits Authorization on public GET and forwards it on requiresAuth", async () => {
    let capturedClient: CommerceApiClient | undefined;
    const recordedAuths: Array<string | null> = [];

    const factory = createZuviMcpServerFactory({
      commerceApiUrl: COMMERCE_API_URL,
      fetchImpl: async (_input, init) => {
        recordedAuths.push(new Headers(init?.headers).get("authorization"));
        return makeJsonResponse({ success: true });
      },
      registerToolsImpl: (_server, ctx) => {
        capturedClient = ctx.commerceApi;
      },
    });

    const handler = createMcpHandler(factory, { legacy: "stateless" });
    try {
      const res = await handler.fetch(makeMcpPingRequest(1, "Bearer user-secret-token"));
      assert.equal(res.status, 200);
      assert.ok(capturedClient);

      await capturedClient.request("/api/restaurants");
      await capturedClient.request("/api/cart", { requiresAuth: true });

      assert.deepEqual(recordedAuths, [null, "Bearer user-secret-token"]);
    } finally {
      await handler.close();
    }
  });

  await test("5. Malformed Authorization header is rejected for requiresAuth without calling fetch", async () => {
    let capturedClient: CommerceApiClient | undefined;
    let fetchCalled = false;

    const factory = createZuviMcpServerFactory({
      commerceApiUrl: COMMERCE_API_URL,
      fetchImpl: async () => {
        fetchCalled = true;
        return makeJsonResponse({ success: true });
      },
      registerToolsImpl: (_server, ctx) => {
        capturedClient = ctx.commerceApi;
      },
    });

    const handler = createMcpHandler(factory, { legacy: "stateless" });
    try {
      const res = await handler.fetch(makeMcpPingRequest(1, "Basic dXNlcjpwYXNz"));
      assert.equal(res.status, 200);
      assert.ok(capturedClient);

      await assert.rejects(
        () => capturedClient!.request("/api/cart", { requiresAuth: true }),
        (error: unknown) => {
          assert.ok(error instanceof CommerceApiError);
          assert.equal(error.status, 401);
          assert.equal(error.code, "AUTH_MISSING_TOKEN");
          return true;
        }
      );
      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  completed = true;
  console.log(`MCP_CLIENT_INTEGRATION_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
