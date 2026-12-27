import assert from "node:assert/strict";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createZuviMcpServerFactory } from "../../services/mcp-server/src/server/create-server.js";

const COMMERCE_API_URL = "http://localhost:4000";
const ORDER_ID_A = "aaaaaaaa-bbbb-4ccc-8ddd-111111111111";
const ORDER_ID_B = "aaaaaaaa-bbbb-4ccc-8ddd-222222222222";
const EXPECTED_TESTS = 13;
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

function makeMcpRpcRequest(
  id: number,
  method: string,
  params: Record<string, unknown> = {},
  authorization?: string,
  signal?: AbortSignal
): Request {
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
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal,
  });
}

async function parseRpcJson(response: Response): Promise<Record<string, unknown>> {
  const contentType = response.headers.get("content-type") ?? "";
  const text = await response.text();
  if (contentType.includes("text/event-stream")) {
    const dataLine = text
      .split(/\r?\n/)
      .find((line) => line.startsWith("data: ") && line.length > 6);
    assert.ok(dataLine, `Expected SSE data line, got: ${text}`);
    return JSON.parse(dataLine.slice(6)) as Record<string, unknown>;
  }
  return JSON.parse(text) as Record<string, unknown>;
}

async function main(): Promise<void> {
  await test("1. tools/list exposes all 8 Zuvi MCP tools including track_order and cancel_order with simulated disclosure", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => makeJsonResponse({ success: true }),
      }),
      { legacy: "stateless" }
    );

    try {
      const response = await handler.fetch(makeMcpRpcRequest(1, "tools/list"));
      assert.equal(response.status, 200);
      const rpc = await parseRpcJson(response);
      const result = rpc.result as {
        tools: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>;
      };
      const names = result.tools.map((t) => t.name).sort();
      assert.deepEqual(names, [
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "place_order",
        "preview_order",
        "search_restaurants",
        "track_order",
        "view_cart",
      ]);

      const trackTool = result.tools.find((t) => t.name === "track_order")!;
      const cancelTool = result.tools.find((t) => t.name === "cancel_order")!;
      assert.match(trackTool.description ?? "", /isSimulated=true/i);
      assert.match(trackTool.description ?? "", /NO live.*dispatch|NO.*GPS/i);
      assert.match(cancelTool.description ?? "", /PLACED or ACCEPTED/);
      assert.equal(trackTool.inputSchema?.additionalProperties, false);
      assert.equal(cancelTool.inputSchema?.additionalProperties, false);
    } finally {
      await handler.close();
    }
  });

  await test("2. track_order sends authenticated GET /api/orders/:orderId/track and preserves full simulated response", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    let capturedAuth: string | null = null;
    let capturedBody: BodyInit | null | undefined;

    const trackingPayload = {
      success: true,
      orderId: ORDER_ID_A,
      status: "PREPARING",
      subtotal: 343,
      deliveryFee: 30,
      total: 373,
      currency: "INR",
      tracking: {
        currentStage: "PREPARING",
        stageIndex: 2,
        totalStages: 5,
        stages: ["PLACED", "ACCEPTED", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"],
        nextStage: "OUT_FOR_DELIVERY",
        isTerminal: false,
        isSimulated: true,
        estimatedDeliveryMinutes: 18,
        estimatedDeliveryAt: "2026-12-25T15:00:00.000Z",
        canCancel: false,
        cancellationPolicy: "Orders may be cancelled only while status is PLACED or ACCEPTED.",
        note: "Simulated order lifecycle tracking for prototype demonstration.",
      },
    };

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedMethod = init?.method ?? "";
          capturedAuth = new Headers(init?.headers).get("authorization");
          capturedBody = init?.body;
          return makeJsonResponse(trackingPayload);
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          2,
          "tools/call",
          { name: "track_order", arguments: { orderId: ORDER_ID_A } },
          "Bearer track-user-token"
        )
      );

      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, `http://localhost:4000/api/orders/${ORDER_ID_A}/track`);
      assert.equal(capturedMethod, "GET");
      assert.equal(capturedAuth, "Bearer track-user-token");
      assert.equal(capturedBody, undefined);

      const payload = JSON.parse(result.content[0].text) as typeof trackingPayload;
      assert.deepEqual(payload, trackingPayload);
      assert.equal(payload.tracking.isSimulated, true);
    } finally {
      await handler.close();
    }
  });

  await test("3. cancel_order sends authenticated POST /api/orders/:orderId/cancel with no request body", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    let capturedAuth: string | null = null;
    let capturedBody: BodyInit | null | undefined;

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedMethod = init?.method ?? "";
          capturedAuth = new Headers(init?.headers).get("authorization");
          capturedBody = init?.body;
          return makeJsonResponse({
            success: true,
            orderId: ORDER_ID_A,
            previousStatus: "PLACED",
            status: "CANCELLED",
            canCancel: false,
            isTerminal: true,
            message: "Order has been cancelled successfully.",
          });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          3,
          "tools/call",
          { name: "cancel_order", arguments: { orderId: ORDER_ID_A } },
          "Bearer cancel-user-token"
        )
      );

      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, `http://localhost:4000/api/orders/${ORDER_ID_A}/cancel`);
      assert.equal(capturedMethod, "POST");
      assert.equal(capturedAuth, "Bearer cancel-user-token");
      assert.equal(capturedBody, undefined);

      const payload = JSON.parse(result.content[0].text) as { success: boolean; status: string };
      assert.equal(payload.success, true);
      assert.equal(payload.status, "CANCELLED");
    } finally {
      await handler.close();
    }
  });

  await test("4. Both tools reject invalid orderId UUIDs without calling fetch", async () => {
    let fetchCalled = false;
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => {
          fetchCalled = true;
          return makeJsonResponse({ success: true });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      for (const badId of ["", "not-a-uuid", "../orders/abc", "R001", `${ORDER_ID_A}/cancel`]) {
        for (const toolName of ["track_order", "cancel_order"]) {
          const res = await handler.fetch(
            makeMcpRpcRequest(
              4,
              "tools/call",
              { name: toolName, arguments: { orderId: badId } },
              "Bearer tok"
            )
          );
          const rpc = await parseRpcJson(res);
          assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
        }
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("5. Both tools reject unknown extra fields (userId, jwt, price) without calling fetch", async () => {
    let fetchCalled = false;
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => {
          fetchCalled = true;
          return makeJsonResponse({ success: true });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const badCalls = [
        { name: "track_order", arguments: { orderId: ORDER_ID_A, userId: "victim" } },
        { name: "track_order", arguments: { orderId: ORDER_ID_A, jwt: "fake" } },
        { name: "track_order", arguments: { orderId: ORDER_ID_A, price: 1 } },
        { name: "cancel_order", arguments: { orderId: ORDER_ID_A, userId: "victim" } },
        { name: "cancel_order", arguments: { orderId: ORDER_ID_A, jwt: "fake" } },
        { name: "cancel_order", arguments: { orderId: ORDER_ID_A, price: 1 } },
      ];

      for (const params of badCalls) {
        const res = await handler.fetch(
          makeMcpRpcRequest(5, "tools/call", params, "Bearer tok")
        );
        const rpc = await parseRpcJson(res);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("6. Both tools require valid Bearer tokens and reject missing/malformed headers without calling fetch", async () => {
    let fetchCalled = false;
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => {
          fetchCalled = true;
          return makeJsonResponse({ success: true });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      for (const auth of [undefined, "", "Basic dXNlcjpwYXNz", "Bearer"]) {
        for (const toolName of ["track_order", "cancel_order"]) {
          const res = await handler.fetch(
            makeMcpRpcRequest(
              6,
              "tools/call",
              { name: toolName, arguments: { orderId: ORDER_ID_A } },
              auth
            )
          );
          const rpc = await parseRpcJson(res);
          const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
          assert.equal(result.isError, true);
          assert.equal(
            (JSON.parse(result.content[0].text) as { error: string }).error,
            "AUTH_MISSING_TOKEN"
          );
        }
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("7. Owner-scoped 404 ORDER_NOT_FOUND error is preserved for both tools", async () => {
    for (const toolName of ["track_order", "cancel_order"]) {
      const handler = createMcpHandler(
        createZuviMcpServerFactory({
          commerceApiUrl: COMMERCE_API_URL,
          fetchImpl: async () =>
            makeJsonResponse(
              { success: false, error: "ORDER_NOT_FOUND", message: "Order not found" },
              404
            ),
        }),
        { legacy: "stateless" }
      );

      try {
        const res = await handler.fetch(
          makeMcpRpcRequest(
            7,
            "tools/call",
            { name: toolName, arguments: { orderId: ORDER_ID_B } },
            "Bearer other-user-token"
          )
        );
        const rpc = await parseRpcJson(res);
        const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(result.isError, true);
        const body = JSON.parse(result.content[0].text) as {
          success: boolean;
          error: string;
          status: number;
        };
        assert.equal(body.success, false);
        assert.equal(body.error, "ORDER_NOT_FOUND");
        assert.equal(body.status, 404);
      } finally {
        await handler.close();
      }
    }
  });

  await test("8. Cancellation errors for already-cancelled, delivered, and non-cancellable statuses are preserved", async () => {
    const cases = [
      { code: "ORDER_ALREADY_CANCELLED", message: "This order has already been cancelled." },
      { code: "ORDER_ALREADY_DELIVERED", message: "This order has already been delivered." },
      { code: "ORDER_NOT_CANCELLABLE", message: "Order cannot be cancelled while status is 'PREPARING'." },
    ];

    for (const c of cases) {
      const handler = createMcpHandler(
        createZuviMcpServerFactory({
          commerceApiUrl: COMMERCE_API_URL,
          fetchImpl: async () =>
            makeJsonResponse({ success: false, error: c.code, message: c.message }, 409),
        }),
        { legacy: "stateless" }
      );

      try {
        const res = await handler.fetch(
          makeMcpRpcRequest(
            8,
            "tools/call",
            { name: "cancel_order", arguments: { orderId: ORDER_ID_A } },
            "Bearer valid-token"
          )
        );
        const rpc = await parseRpcJson(res);
        const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(result.isError, true);
        const body = JSON.parse(result.content[0].text) as {
          success: boolean;
          error: string;
          status: number;
        };
        assert.equal(body.success, false);
        assert.equal(body.error, c.code);
        assert.equal(body.status, 409);
        assert.ok(!("status" in body && String((body as { status: unknown }).status) === "CANCELLED"));
      } finally {
        await handler.close();
      }
    }
  });

  await test("9. Failed cancellation with HTTP 200 success:false is never reported as success", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () =>
          makeJsonResponse(
            {
              success: false,
              error: "ORDER_NOT_CANCELLABLE",
              message: "Cannot cancel order",
            },
            200
          ),
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          9,
          "tools/call",
          { name: "cancel_order", arguments: { orderId: ORDER_ID_A } },
          "Bearer valid-token"
        )
      );
      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.equal(result.isError, true);
      const body = JSON.parse(result.content[0].text) as { success: boolean; error: string };
      assert.equal(body.success, false);
      assert.equal(body.error, "ORDER_NOT_CANCELLABLE");
    } finally {
      await handler.close();
    }
  });

  await test("10. Concurrent track_order and cancel_order calls isolate Bearer tokens", async () => {
    const seen: Record<string, string | null> = {};

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          const url = String(input);
          const auth = new Headers(init?.headers).get("authorization");
          const isAlice = url.includes(ORDER_ID_A);
          await new Promise((resolve) => setTimeout(resolve, isAlice ? 30 : 5));
          seen[isAlice ? "alice" : "bob"] = auth;
          return makeJsonResponse({ success: true, orderId: isAlice ? ORDER_ID_A : ORDER_ID_B });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const [rA, rB] = await Promise.all([
        handler.fetch(
          makeMcpRpcRequest(
            10,
            "tools/call",
            { name: "track_order", arguments: { orderId: ORDER_ID_A } },
            "Bearer alice-track-token"
          )
        ),
        handler.fetch(
          makeMcpRpcRequest(
            11,
            "tools/call",
            { name: "cancel_order", arguments: { orderId: ORDER_ID_B } },
            "Bearer bob-cancel-token"
          )
        ),
      ]);

      assert.notEqual(((await parseRpcJson(rA)).result as { isError?: boolean }).isError, true);
      assert.notEqual(((await parseRpcJson(rB)).result as { isError?: boolean }).isError, true);
      assert.equal(seen.alice, "Bearer alice-track-token");
      assert.equal(seen.bob, "Bearer bob-cancel-token");
    } finally {
      await handler.close();
    }
  });

  await test("11. Request cancellation signal propagates to upstream fetch inside track_order", async () => {
    let upstreamAborted = false;
    const caller = new AbortController();

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            if (init?.signal?.aborted) {
              upstreamAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            init?.signal?.addEventListener("abort", () => {
              upstreamAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      }),
      { legacy: "stateless" }
    );

    try {
      setTimeout(() => caller.abort(), 20);
      await handler
        .fetch(
          makeMcpRpcRequest(
            12,
            "tools/call",
            { name: "track_order", arguments: { orderId: ORDER_ID_A } },
            "Bearer tok",
            caller.signal
          )
        )
        .catch(() => undefined);

      // Allow abort microtasks to settle
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(upstreamAborted, true);
    } finally {
      await handler.close();
    }
  });

  await test("12. Request cancellation signal propagates to upstream fetch inside cancel_order", async () => {
    let upstreamAborted = false;
    const caller = new AbortController();

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            if (init?.signal?.aborted) {
              upstreamAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
              return;
            }
            init?.signal?.addEventListener("abort", () => {
              upstreamAborted = true;
              reject(new DOMException("Aborted", "AbortError"));
            });
          }),
      }),
      { legacy: "stateless" }
    );

    try {
      setTimeout(() => caller.abort(), 20);
      await handler
        .fetch(
          makeMcpRpcRequest(
            13,
            "tools/call",
            { name: "cancel_order", arguments: { orderId: ORDER_ID_A } },
            "Bearer tok",
            caller.signal
          )
        )
        .catch(() => undefined);

      // Allow abort microtasks to settle
      await new Promise((resolve) => setTimeout(resolve, 25));
      assert.equal(upstreamAborted, true);
    } finally {
      await handler.close();
    }
  });

  await test("13. Unexpected thrown error from fetchImpl does not leak secrets or stack traces", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => {
          throw new Error("DB_SECRET=supersecret\nat tracking.ts:42");
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          13,
          "tools/call",
          { name: "track_order", arguments: { orderId: ORDER_ID_A } },
          "Bearer tok"
        )
      );
      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.equal(result.isError, true);
      assert.ok(!result.content[0].text.includes("supersecret"));
      assert.ok(!result.content[0].text.includes("tracking.ts"));
    } finally {
      await handler.close();
    }
  });

  assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  completed = true;
  console.log(`TRACKING_TOOLS_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
