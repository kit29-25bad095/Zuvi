import assert from "node:assert/strict";
import { createMcpHandler } from "@modelcontextprotocol/server";
import { createZuviMcpServerFactory } from "../../services/mcp-server/src/server/create-server.js";

const COMMERCE_API_URL = "http://localhost:4000";
const VALID_UUID = "11111111-2222-4333-8444-555555555555";
const EXPECTED_TESTS = 11;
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
  await test("1. tools/list exposes preview_order and place_order with safety descriptions", async () => {
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async () => makeJsonResponse({ success: true }),
      }),
      { legacy: "stateless" }
    );

    try {
      const response = await handler.fetch(makeMcpRpcRequest(1, "tools/list"));
      const rpc = await parseRpcJson(response);
      const result = rpc.result as {
        tools: Array<{ name: string; description?: string; inputSchema?: Record<string, unknown> }>;
      };
      const names = result.tools.map((t) => t.name).sort();
      assert.ok(names.includes("preview_order"));
      assert.ok(names.includes("place_order"));

      const previewTool = result.tools.find((t) => t.name === "preview_order")!;
      const placeTool = result.tools.find((t) => t.name === "place_order")!;
      assert.match(previewTool.description ?? "", /NOT persisted/i);
      assert.match(previewTool.description ?? "", /assuranceReport/i);
      assert.match(placeTool.description ?? "", /\/api\/orders\/confirm/);
      assert.match(placeTool.description ?? "", /extraConfirmed=true/i);
      assert.equal(previewTool.inputSchema?.additionalProperties, false);
      assert.equal(placeTool.inputSchema?.additionalProperties, false);
    } finally {
      await handler.close();
    }
  });

  await test("2. preview_order maps only supplied addressId/constraints and preserves full assuranceReport", async () => {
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
              preview: {
                id: "prev-1",
                confirmationId: "conf-123",
                canConfirm: true,
                requiresExtraConfirmation: false,
                assuranceReport: {
                  overallStatus: "PASS",
                  passportId: "pass-1",
                  validators: [{ name: "allergen", status: "PASS" }],
                },
              },
            },
            201
          );
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          2,
          "tools/call",
          {
            name: "preview_order",
            arguments: {
              addressId: VALID_UUID,
              constraints: {
                diet: "veg",
                addAllergens: ["Peanut"],
                maxBudget: 500,
                maxDeliveryMinutes: 40,
                spicePreference: { max: 3, priority: "soft" },
                addRestrictions: [
                  { type: "exclude_ingredient", value: "garlic", priority: "hard" },
                ],
              },
            },
          },
          "Bearer preview-user-token"
        )
      );

      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean; content: Array<{ text: string }> };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, "http://localhost:4000/api/orders/preview");
      assert.equal(capturedMethod, "POST");
      assert.equal(capturedAuth, "Bearer preview-user-token");
      assert.deepEqual(JSON.parse(capturedBody), {
        addressId: VALID_UUID,
        constraints: {
          diet: "veg",
          addAllergens: ["peanut"],
          maxBudget: 500,
          maxDeliveryMinutes: 40,
          spicePreference: { max: 3, priority: "soft" },
          addRestrictions: [
            { type: "exclude_ingredient", value: "garlic", priority: "hard" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0].text) as {
        preview: { assuranceReport: { passportId: string; overallStatus: string } };
      };
      assert.equal(payload.preview.assuranceReport.passportId, "pass-1");
      assert.equal(payload.preview.assuranceReport.overallStatus, "PASS");
    } finally {
      await handler.close();
    }
  });

  await test("3. preview_order with empty arguments sends {} body without invented fields", async () => {
    let capturedBody = "";
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) => {
          capturedBody = typeof init?.body === "string" ? init.body : "";
          return makeJsonResponse({ success: true, preview: { id: "p-1" } }, 201);
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(3, "tools/call", { name: "preview_order", arguments: {} }, "Bearer tok")
      );
      const rpc = await parseRpcJson(res);
      assert.notEqual((rpc.result as { isError?: boolean }).isError, true);
      assert.deepEqual(JSON.parse(capturedBody), {});
    } finally {
      await handler.close();
    }
  });

  await test("4. preview_order rejects invalid UUID and invalid constraints without calling fetch", async () => {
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
      const badInputs = [
        { addressId: "not-a-uuid" },
        { constraints: { maxBudget: -10 } },
        { constraints: { maxDeliveryMinutes: 500 } },
        { constraints: { diet: "keto" } },
        { constraints: { spicePreference: { min: 9 } } },
        { constraints: { unknownConstraint: true } },
      ];

      for (const args of badInputs) {
        const res = await handler.fetch(
          makeMcpRpcRequest(4, "tools/call", { name: "preview_order", arguments: args }, "Bearer tok")
        );
        const rpc = await parseRpcJson(res);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("5. Both tools reject unknown extra fields (userId, price, jwt)", async () => {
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
        { name: "preview_order", arguments: { userId: "victim" } },
        { name: "preview_order", arguments: { price: 1 } },
        { name: "place_order", arguments: { confirmationId: "conf-1", userId: "victim" } },
        { name: "place_order", arguments: { confirmationId: "conf-1", price: 1 } },
        { name: "place_order", arguments: { confirmationId: "conf-1", jwt: "fake" } },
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

  await test("6. place_order posts strictly to /api/orders/confirm and omits extraConfirmed when absent", async () => {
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
              order: { id: "ord-1", status: "PLACED", total: 373 },
              previewId: "prev-1",
              confirmationId: "conf-xyz",
            },
            201
          );
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const res = await handler.fetch(
        makeMcpRpcRequest(
          6,
          "tools/call",
          { name: "place_order", arguments: { confirmationId: "  conf-xyz  " } },
          "Bearer order-user-token"
        )
      );

      const rpc = await parseRpcJson(res);
      const result = rpc.result as { isError?: boolean };
      assert.notEqual(result.isError, true);
      assert.equal(capturedUrl, "http://localhost:4000/api/orders/confirm");
      assert.equal(capturedMethod, "POST");
      assert.equal(capturedAuth, "Bearer order-user-token");
      const parsedBody = JSON.parse(capturedBody) as Record<string, unknown>;
      assert.deepEqual(parsedBody, { confirmationId: "conf-xyz" });
      assert.equal("extraConfirmed" in parsedBody, false);
    } finally {
      await handler.close();
    }
  });

  await test("7. place_order forwards explicit extraConfirmed only when supplied", async () => {
    const bodies: Array<Record<string, unknown>> = [];
    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) => {
          bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
          return makeJsonResponse({ success: true, order: { id: "ord-2" } }, 201);
        },
      }),
      { legacy: "stateless" }
    );

    try {
      await handler.fetch(
        makeMcpRpcRequest(
          7,
          "tools/call",
          { name: "place_order", arguments: { confirmationId: "conf-a", extraConfirmed: false } },
          "Bearer tok"
        )
      );
      await handler.fetch(
        makeMcpRpcRequest(
          8,
          "tools/call",
          { name: "place_order", arguments: { confirmationId: "conf-b", extraConfirmed: true } },
          "Bearer tok"
        )
      );

      assert.deepEqual(bodies, [
        { confirmationId: "conf-a", extraConfirmed: false },
        { confirmationId: "conf-b", extraConfirmed: true },
      ]);
    } finally {
      await handler.close();
    }
  });

  await test("8. place_order rejects missing, empty, or oversized confirmationId without calling fetch", async () => {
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
        {},
        { confirmationId: "" },
        { confirmationId: "   " },
        { confirmationId: "x".repeat(129) },
      ];

      for (const args of badArgs) {
        const res = await handler.fetch(
          makeMcpRpcRequest(9, "tools/call", { name: "place_order", arguments: args }, "Bearer tok")
        );
        const rpc = await parseRpcJson(res);
        assert.ok(rpc.error || (rpc.result as { isError?: boolean })?.isError === true);
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("9. Both tools require valid Bearer authentication without calling fetch", async () => {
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
      for (const auth of [undefined, "Basic abc"]) {
        const r1 = await handler.fetch(
          makeMcpRpcRequest(10, "tools/call", { name: "preview_order", arguments: {} }, auth)
        );
        const res1 = (await parseRpcJson(r1)).result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(res1.isError, true);
        assert.equal((JSON.parse(res1.content[0].text) as { error: string }).error, "AUTH_MISSING_TOKEN");

        const r2 = await handler.fetch(
          makeMcpRpcRequest(
            11,
            "tools/call",
            { name: "place_order", arguments: { confirmationId: "conf-1" } },
            auth
          )
        );
        const res2 = (await parseRpcJson(r2)).result as { isError?: boolean; content: Array<{ text: string }> };
        assert.equal(res2.isError, true);
        assert.equal((JSON.parse(res2.content[0].text) as { error: string }).error, "AUTH_MISSING_TOKEN");
      }

      assert.equal(fetchCalled, false);
    } finally {
      await handler.close();
    }
  });

  await test("10. Assurance BLOCK/UNCERTAIN, stale/expired preview, and EXTRA_CONFIRMATION_REQUIRED errors are preserved", async () => {
    const errorCases = [
      { tool: "preview_order", args: {}, status: 422, code: "ASSURANCE_FAILED", message: "Assurance BLOCK" },
      { tool: "preview_order", args: {}, status: 422, code: "UNCERTAIN_ALLERGEN_METADATA", message: "Allergen metadata missing" },
      { tool: "place_order", args: { confirmationId: "c1" }, status: 409, code: "PREVIEW_EXPIRED", message: "Preview expired" },
      { tool: "place_order", args: { confirmationId: "c1" }, status: 409, code: "PREVIEW_INVALIDATED", message: "Preview invalidated" },
      { tool: "place_order", args: { confirmationId: "c1" }, status: 409, code: "CONSTRAINTS_CHANGED", message: "Constraints changed" },
      { tool: "place_order", args: { confirmationId: "c1" }, status: 422, code: "EXTRA_CONFIRMATION_REQUIRED", message: "Extra confirmation required above 2000" },
    ];

    for (const c of errorCases) {
      const handler = createMcpHandler(
        createZuviMcpServerFactory({
          commerceApiUrl: COMMERCE_API_URL,
          fetchImpl: async () =>
            makeJsonResponse({ success: false, error: c.code, message: c.message }, c.status),
        }),
        { legacy: "stateless" }
      );

      try {
        const res = await handler.fetch(
          makeMcpRpcRequest(
            12,
            "tools/call",
            { name: c.tool, arguments: c.args },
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
        assert.equal(body.status, c.status);
        assert.ok(!("order" in body));
      } finally {
        await handler.close();
      }
    }
  });

  await test("11. Concurrent place_order requests isolate Bearer tokens across users", async () => {
    const seen: Record<string, string | null> = {};

    const handler = createMcpHandler(
      createZuviMcpServerFactory({
        commerceApiUrl: COMMERCE_API_URL,
        fetchImpl: async (_input, init) => {
          const auth = new Headers(init?.headers).get("authorization");
          const body = JSON.parse(String(init?.body)) as { confirmationId: string };
          await new Promise((resolve) =>
            setTimeout(resolve, body.confirmationId === "conf-alice" ? 30 : 5)
          );
          seen[body.confirmationId] = auth;
          return makeJsonResponse({ success: true, order: { id: `ord-${body.confirmationId}` } }, 201);
        },
      }),
      { legacy: "stateless" }
    );

    try {
      const [rA, rB] = await Promise.all([
        handler.fetch(
          makeMcpRpcRequest(
            13,
            "tools/call",
            { name: "place_order", arguments: { confirmationId: "conf-alice" } },
            "Bearer alice-order-token"
          )
        ),
        handler.fetch(
          makeMcpRpcRequest(
            14,
            "tools/call",
            { name: "place_order", arguments: { confirmationId: "conf-bob" } },
            "Bearer bob-order-token"
          )
        ),
      ]);

      assert.notEqual(((await parseRpcJson(rA)).result as { isError?: boolean }).isError, true);
      assert.notEqual(((await parseRpcJson(rB)).result as { isError?: boolean }).isError, true);
      assert.equal(seen["conf-alice"], "Bearer alice-order-token");
      assert.equal(seen["conf-bob"], "Bearer bob-order-token");
    } finally {
      await handler.close();
    }
  });

  assert.equal(passed, EXPECTED_TESTS, `Expected ${EXPECTED_TESTS} tests, ran ${passed}`);
  completed = true;
  console.log(`ORDER_TOOLS_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
