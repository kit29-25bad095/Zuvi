import assert from "node:assert/strict";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createZuviMcpServerFactory } from "../../services/mcp-server/src/server/create-server.js";
import { toToolError } from "../../services/mcp-server/src/tools/tool-result.js";

const COMMERCE_API_URL = "http://localhost:4000";
const EXPECTED_TESTS = 8;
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
  await test("1. tools/list registers search_restaurants and get_menu with safety descriptions", async () => {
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
      assert.ok(names.includes("search_restaurants"));
      assert.ok(names.includes("get_menu"));

      const searchTool = result.tools.find((t) => t.name === "search_restaurants")!;
      const menuTool = result.tools.find((t) => t.name === "get_menu")!;
      assert.match(searchTool.description ?? "", /untrusted catalogue data/i);
      assert.match(searchTool.description ?? "", /prompt-injection/i);
      assert.match(menuTool.description ?? "", /allergen-free/i);
      assert.match(menuTool.description ?? "", /allergenSafetyNote/i);
      assert.equal(menuTool.inputSchema?.type, "object");
    } finally {
      await handler.close();
    }
  });

  await test("2. search_restaurants maps filters/pagination and omits Authorization header", async () => {
    let capturedUrl = "";
    let capturedAuth: string | null = "unexpected";

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedAuth = new Headers(init?.headers).get("authorization");
          return makeJsonResponse({
            success: true,
            count: 1,
            restaurants: [{ id: "R001", name: "Chaat Hub 1" }],
          });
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
            name: "search_restaurants",
            arguments: {
              city: "Chennai",
              minRating: 4.2,
              isOpen: true,
              maxPriceBand: 2,
              sortBy: "rating",
              sortOrder: "desc",
              page: 1,
              limit: 10,
            },
          },
          "Bearer should-not-be-forwarded"
        )
      );

      assert.equal(response.status, 200);
      const rpc = await parseRpcJson(response);
      const result = rpc.result as { isError?: boolean; content: Array<{ type: string; text: string }> };
      assert.notEqual(result.isError, true);

      const url = new URL(capturedUrl);
      assert.equal(url.pathname, "/api/restaurants");
      assert.equal(url.searchParams.get("city"), "Chennai");
      assert.equal(url.searchParams.get("minRating"), "4.2");
      assert.equal(url.searchParams.get("isOpen"), "true");
      assert.equal(url.searchParams.get("maxPriceBand"), "2");
      assert.equal(url.searchParams.get("sortBy"), "rating");
      assert.equal(url.searchParams.get("sortOrder"), "desc");
      assert.equal(url.searchParams.get("page"), "1");
      assert.equal(url.searchParams.get("limit"), "10");
      assert.equal(capturedAuth, null);

      const payload = JSON.parse(result.content[0].text) as { success: boolean; count: number };
      assert.equal(payload.success, true);
      assert.equal(payload.count, 1);
    } finally {
      await handler.close();
    }
  });

  await test("3. get_menu encodes restaurantId, serializes allergen arrays as CSV, preserves warnings, omits Authorization", async () => {
    let capturedUrl = "";
    let capturedAuth: string | null = "unexpected";

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (input, init) => {
          capturedUrl = String(input);
          capturedAuth = new Headers(init?.headers).get("authorization");
          return makeJsonResponse({
            success: true,
            restaurant: { id: "R_01", name: "Test Kitchen" },
            metadataSummary: { totalDishes: 1, missingAllergenDishes: 1 },
            allergenSafetyNote:
              "Dishes with allergenMetadataStatus='MISSING' have empty allergen arrays, which does NOT prove they are allergen-free.",
            dishes: [{ id: "D0001", allergens: [], allergenMetadataStatus: "MISSING" }],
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
          {
            name: "get_menu",
            arguments: {
              restaurantId: "R_01",
              vegType: "veg",
              jainFriendly: true,
              minPrice: 100,
              maxPrice: 500,
              minSpice: 1,
              maxSpice: 3,
              containsAllergen: ["Gluten", "gluten", "Dairy"],
              excludeAllergen: ["Peanut", "tree_nut", "peanut"],
              includeUnknownAllergens: false,
            },
          },
          "Bearer should-not-be-forwarded"
        )
      );

      assert.equal(response.status, 200);
      const rpc = await parseRpcJson(response);
      const result = rpc.result as { isError?: boolean; content: Array<{ type: string; text: string }> };
      assert.notEqual(result.isError, true);

      const url = new URL(capturedUrl);
      assert.equal(url.pathname, "/api/restaurants/R_01/menu");
      assert.equal(url.searchParams.has("restaurantId"), false);
      assert.equal(url.searchParams.get("vegType"), "veg");
      assert.equal(url.searchParams.get("jainFriendly"), "true");
      assert.equal(url.searchParams.get("containsAllergen"), "gluten,dairy");
      assert.equal(url.searchParams.get("excludeAllergen"), "peanut,tree_nut");
      assert.equal(url.searchParams.get("includeUnknownAllergens"), "false");
      assert.equal(capturedAuth, null);

      const payload = JSON.parse(result.content[0].text) as {
        allergenSafetyNote?: string;
        metadataSummary: { missingAllergenDishes: number };
      };
      assert.equal(payload.metadataSummary.missingAllergenDishes, 1);
      assert.match(payload.allergenSafetyNote ?? "", /does NOT prove/i);
    } finally {
      await handler.close();
    }
  });

  await test("4. get_menu rejects invalid restaurantId without calling fetch", async () => {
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
      for (const badId of ["../R001", "R001/menu", "R 01", "THIS_ID_IS_WAY_TOO_LONG"]) {
        const response = await handler.fetch(
          makeMcpRpcRequest(4, "tools/call", {
            name: "get_menu",
            arguments: { restaurantId: badId },
          })
        );
        const rpc = await parseRpcJson(response);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }
      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("5. get_menu rejects minPrice > maxPrice and minSpice > maxSpice", async () => {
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
      const badPrice = await handler.fetch(
        makeMcpRpcRequest(5, "tools/call", {
          name: "get_menu",
          arguments: { restaurantId: "R001", minPrice: 500, maxPrice: 100 },
        })
      );
      const rpcPrice = await parseRpcJson(badPrice);
      assert.ok(rpcPrice.error || (rpcPrice.result as { isError?: boolean })?.isError === true);

      const badSpice = await handler.fetch(
        makeMcpRpcRequest(6, "tools/call", {
          name: "get_menu",
          arguments: { restaurantId: "R001", minSpice: 4, maxSpice: 2 },
        })
      );
      const rpcSpice = await parseRpcJson(badSpice);
      assert.ok(rpcSpice.error || (rpcSpice.result as { isError?: boolean })?.isError === true);

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("6. Both tools reject unknown extra fields (including userId)", async () => {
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
      const r1 = await handler.fetch(
        makeMcpRpcRequest(7, "tools/call", {
          name: "search_restaurants",
          arguments: { city: "Chennai", userId: "evil-user" },
        })
      );
      const rpc1 = await parseRpcJson(r1);
      assert.ok(rpc1.error || (rpc1.result as { isError?: boolean })?.isError === true);

      const r2 = await handler.fetch(
        makeMcpRpcRequest(8, "tools/call", {
          name: "get_menu",
          arguments: { restaurantId: "R001", unexpectedField: true },
        })
      );
      const rpc2 = await parseRpcJson(r2);
      assert.ok(rpc2.error || (rpc2.result as { isError?: boolean })?.isError === true);

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("7. CommerceApiError maps to safe MCP isError result without leaking secrets", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () =>
          makeJsonResponse(
            {
              success: false,
              error: "NOT_FOUND",
              message: "Restaurant 'R999' not found",
            },
            404
          ),
      }),
      { legacy: "stateless" }
    );

    try {
      const response = await handler.fetch(
        makeMcpRpcRequest(9, "tools/call", {
          name: "get_menu",
          arguments: { restaurantId: "R999" },
        })
      );
      const rpc = await parseRpcJson(response);
      const result = rpc.result as { isError?: boolean; content: Array<{ type: string; text: string }> };
      assert.equal(result.isError, true);
      const body = JSON.parse(result.content[0].text) as {
        success: boolean;
        error: string;
        status: number;
        message: string;
      };
      assert.equal(body.success, false);
      assert.equal(body.error, "NOT_FOUND");
      assert.equal(body.status, 404);
      assert.equal(body.message, "Restaurant 'R999' not found");
    } finally {
      await handler.close();
    }
  });

  await test("8. toToolError hides raw unexpected error messages and stack traces", () => {
    const errResult = toToolError(new Error("INTERNAL_DB_SECRET=topsecret\nat secret.ts:12"));
    assert.equal(errResult.isError, true);
    const first = errResult.content[0] as { type: string; text: string };
    assert.ok(!first.text.includes("topsecret"));
    assert.ok(!first.text.includes("secret.ts"));
    const body = JSON.parse(first.text) as { success: boolean; error: string };
    assert.equal(body.success, false);
    assert.equal(body.error, "INTERNAL_ERROR");
  });

  assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  completed = true;
  console.log(`DISCOVERY_TOOLS_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
