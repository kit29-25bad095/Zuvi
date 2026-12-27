import assert from "node:assert/strict";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createZuviMcpServerFactory } from "../../services/mcp-server/src/server/create-server.js";

const COMMERCE_API_URL = "http://localhost:4000";
const EXPECTED_TESTS = 9;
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
  authorization?: string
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
  await test("1. tools/list exposes add_to_cart and view_cart alongside discovery tools", async () => {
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
      assert.ok(names.includes("add_to_cart"));
      assert.ok(names.includes("view_cart"));

      const addTool = result.tools.find((t) => t.name === "add_to_cart")!;
      assert.match(addTool.description ?? "", /UNCERTAIN_ALLERGEN_METADATA/);
      assert.equal(addTool.inputSchema?.additionalProperties, false);
    } finally {
      await handler.close();
    }
  });

  await test("2. add_to_cart sends authenticated POST /api/cart/items with exact body", async () => {
    let capturedUrl = "";
    let capturedMethod = "";
    let capturedAuth: string | null = null;
    let capturedBody = "";

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedMethod = init?.method ?? "";
          capturedAuth = new Headers(init?.headers).get("authorization");
          capturedBody = typeof init?.body === "string" ? init.body : "";
          return makeJsonResponse(
            {
              success: true,
              item: { id: "ci-1", dishId: "D0003", quantity: 2 },
              cart: { cartId: "c-1", itemCount: 2, subtotal: 686 },
            },
            201
          );
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const response = await handler.fetch(
        makeMcpRpcRequest(
          2,
          "tools/call",
          {
            name: "add_to_cart",
            arguments: { dishId: "D0003", quantity: 2 },
          },
          "Bearer cart-user-token"
        )
      );

      const rpc = await parseRpcJson(response);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, "http://localhost:4000/api/cart/items");
      assert.equal(capturedMethod, "POST");
      assert.equal(capturedAuth, "Bearer cart-user-token");
      assert.deepEqual(JSON.parse(capturedBody), { dishId: "D0003", quantity: 2 });
    } finally {
      await handler.close();
    }
  });

  await test("3. view_cart sends authenticated GET /api/cart with no query or body", async () => {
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
            cart: { cartId: "c-1", itemCount: 0, items: [], subtotal: 0 },
          });
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const response = await handler.fetch(
        makeMcpRpcRequest(
          3,
          "tools/call",
          { name: "view_cart", arguments: {} },
          "Bearer view-user-token"
        )
      );

      const rpc = await parseRpcJson(response);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, "http://localhost:4000/api/cart");
      assert.equal(capturedMethod, "GET");
      assert.equal(capturedAuth, "Bearer view-user-token");
      assert.equal(capturedBody, undefined);
    } finally {
      await handler.close();
    }
  });

  await test("4. Missing and malformed Bearer tokens fail safely without calling fetch", async () => {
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
      for (const authHeader of [undefined, "Basic dXNlcjpwYXNz", "Bearer"]) {
        const r1 = await handler.fetch(
          makeMcpRpcRequest(
            4,
            "tools/call",
            { name: "add_to_cart", arguments: { dishId: "D0003", quantity: 1 } },
            authHeader
          )
        );
        const rpc1 = await parseRpcJson(r1);
        const res1 = rpc1.result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(res1.isError, true);
        assert.equal((JSON.parse(res1.content[0].text) as { error: string }).error, "AUTH_MISSING_TOKEN");

        const r2 = await handler.fetch(
          makeMcpRpcRequest(5, "tools/call", { name: "view_cart", arguments: {} }, authHeader)
        );
        const rpc2 = await parseRpcJson(r2);
        const res2 = rpc2.result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(res2.isError, true);
        assert.equal((JSON.parse(res2.content[0].text) as { error: string }).error, "AUTH_MISSING_TOKEN");
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("5. userId, price, and other extra fields are rejected without calling fetch", async () => {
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
        { name: "add_to_cart", arguments: { dishId: "D0003", quantity: 1, userId: "victim" } },
        { name: "add_to_cart", arguments: { dishId: "D0003", quantity: 1, price: 1 } },
        { name: "view_cart", arguments: { userId: "victim" } },
      ];

      for (const params of badCalls) {
        const res = await handler.fetch(
          makeMcpRpcRequest(6, "tools/call", params, "Bearer valid-token")
        );
        const rpc = await parseRpcJson(res);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("6. Invalid dishId and quantity values are rejected without calling fetch", async () => {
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
      const badArgs = [
        { dishId: "../D0001", quantity: 1 },
        { dishId: "D0001/evil", quantity: 1 },
        { dishId: "D0001_TOO_LONG", quantity: 1 },
        { dishId: "D0001", quantity: 0 },
        { dishId: "D0001", quantity: -2 },
        { dishId: "D0001", quantity: 1.5 },
        { dishId: "D0001", quantity: 100 },
      ];

      for (const args of badArgs) {
        const res = await handler.fetch(
          makeMcpRpcRequest(
            7,
            "tools/call",
            { name: "add_to_cart", arguments: args },
            "Bearer valid-token"
          )
        );
        const rpc = await parseRpcJson(res);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("7. Diet, allergen, and restaurant-mismatch API errors map to MCP isError results", async () => {
    const cases = [
      { status: 422, error: "DIET_RESTRICTION", message: "Veg user cannot add nonveg dish" },
      { status: 422, error: "ALLERGEN_RESTRICTION", message: "Dish contains declared allergen: peanut" },
      { status: 409, error: "RESTAURANT_MISMATCH", message: "Clear your cart before switching restaurants" },
    ];

    for (const c of cases) {
      const handler = createMcpHandler(
        createZuviMcpServerFactory({
          commerceApiUrl: COMMERCE_API_URL,
          fetchImpl: async () =>
            makeJsonResponse({ success: false, error: c.error, message: c.message }, c.status),
        }),
        { legacy: "stateless" }
      );

      try {
        const res = await handler.fetch(
          makeMcpRpcRequest(
            8,
            "tools/call",
            { name: "add_to_cart", arguments: { dishId: "D0010", quantity: 1 } },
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
          message: string;
        };
        assert.equal(body.success, false);
        assert.equal(body.error, c.error);
        assert.equal(body.status, c.status);
        assert.equal(body.message, c.message);
      } finally {
        await handler.close();
      }
    }
  });

  await test("8. UNCERTAIN_ALLERGEN_METADATA is preserved as MCP isError result", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () =>
          makeJsonResponse(
            {
              success: false,
              error: "UNCERTAIN_ALLERGEN_METADATA",
              message: "Allergen metadata is missing for this dish",
            },
            422
          ),
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          9,
          "tools/call",
          { name: "add_to_cart", arguments: { dishId: "D0001", quantity: 1 } },
          "Bearer allergic-user-token"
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
      assert.equal(body.error, "UNCERTAIN_ALLERGEN_METADATA");
      assert.equal(body.status, 422);
    } finally {
      await handler.close();
    }
  });

  await test("9. Concurrent cart calls isolate Bearer tokens across users", async () => {
    const seen: Record<string, string | null> = {};

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) => {
          const auth = new Headers(init?.headers).get("authorization");
          const body = typeof init?.body === "string" ? (JSON.parse(init.body) as { dishId: string }) : { dishId: "view" };
          await new Promise((resolve) => setTimeout(resolve, body.dishId === "D0001" ? 30 : 5));
          seen[body.dishId] = auth;
          return makeJsonResponse({ success: true, dishId: body.dishId }, 201);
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
            { name: "add_to_cart", arguments: { dishId: "D0001", quantity: 1 } },
            "Bearer alice-cart-token"
          )
        ),
        handler.fetch(
          makeMcpRpcRequest(
            11,
            "tools/call",
            { name: "add_to_cart", arguments: { dishId: "D0003", quantity: 2 } },
            "Bearer bob-cart-token"
          )
        ),
      ]);

      const rpcA = await parseRpcJson(rA);
      const rpcB = await parseRpcJson(rB);
      assert.notEqual((rpcA.result as { isError?: boolean }).isError, true);
      assert.notEqual((rpcB.result as { isError?: boolean }).isError, true);
      assert.equal(seen.D0001, "Bearer alice-cart-token");
      assert.equal(seen.D0003, "Bearer bob-cart-token");
    } finally {
      await handler.close();
    }
  });

  assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  completed = true;
  console.log(`CART_TOOLS_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
