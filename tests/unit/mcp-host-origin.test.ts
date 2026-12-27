import assert from "node:assert/strict";
import http from "node:http";
import express, { type Request, type Response } from "express";
import {
  localhostAllowedHostnames,
  localhostAllowedOrigins,
} from "@modelcontextprotocol/server";
import {
  parseHostnameAllowlist,
  parseHostnameEntry,
} from "../../services/mcp-server/src/config/env.js";
import { createHostOriginValidationMiddleware } from "../../services/mcp-server/src/http/node-adapter.js";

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

async function test(name: string, fn: () => void | Promise<void>): Promise<void> {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

interface MockResponseState {
  statusCode: number;
  body: string;
  headers: Map<string, string | string[]>;
  ended: boolean;
}

function createMockRes() {
  const state: MockResponseState = {
    statusCode: 200,
    body: "",
    headers: new Map(),
    ended: false,
  };
  const listeners = new Map<string, Array<() => void>>();

  const res = {
    destroyed: false,
    writableEnded: false,
    status(code: number) {
      state.statusCode = code;
      return res;
    },
    setHeader(key: string, value: string | string[]) {
      state.headers.set(key.toLowerCase(), value);
      return res;
    },
    on(event: string, cb: () => void) {
      const list = listeners.get(event) ?? [];
      list.push(cb);
      listeners.set(event, list);
      return res;
    },
    off(event: string, cb: () => void) {
      const list = listeners.get(event) ?? [];
      listeners.set(
        event,
        list.filter((fn) => fn !== cb)
      );
      return res;
    },
    once(event: string, cb: () => void) {
      return res.on(event, cb);
    },
    write(chunk: Uint8Array) {
      state.body += Buffer.from(chunk).toString("utf8");
      return true;
    },
    end(chunk?: Uint8Array | string) {
      if (chunk !== undefined) {
        state.body +=
          typeof chunk === "string" ? chunk : Buffer.from(chunk).toString("utf8");
      }
      state.ended = true;
      res.writableEnded = true;
      return res;
    },
    json(payload: unknown) {
      state.headers.set("content-type", "application/json");
      return res.end(JSON.stringify(payload));
    },
  };

  return { res: res as unknown as Response, state };
}

function createMockReq(headers: Record<string, string>, path = "/mcp", method = "POST"): Request {
  const normalized: Record<string, string> = {};
  for (const [k, v] of Object.entries(headers)) {
    normalized[k.toLowerCase()] = v;
  }
  return {
    method,
    url: path,
    originalUrl: path,
    headers: normalized,
    get(name: string) {
      return normalized[name.toLowerCase()];
    },
  } as unknown as Request;
}

function httpProbe(
  port: number,
  method: string,
  path: string,
  headers: Record<string, string>
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: "127.0.0.1",
        port,
        method,
        path,
        headers,
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          body += chunk;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode ?? 0, body });
        });
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function main() {
  // --- parseHostnameAllowlist / parseHostnameEntry ---

  await test("1. Parses valid comma-separated hostnames with whitespace trimming and case-insensitive dedup", () => {
    const result = parseHostnameAllowlist(
      "  mcp.internal ,  MCP-Public.up.railway.app , mcp.internal , mcp-public.up.railway.app  ",
      "MCP_ALLOWED_HOSTS",
      "production",
      localhostAllowedHostnames
    );
    assert.deepEqual([...result], ["mcp.internal", "mcp-public.up.railway.app"]);
    assert.equal(Object.isFrozen(result), true);
  });

  await test("2. Rejects empty, leading, trailing, and consecutive comma entries", () => {
    for (const bad of [
      "a.example.com,",
      ",a.example.com",
      "a.example.com,,b.example.com",
      "a.example.com,   ,b.example.com",
    ]) {
      assert.throws(
        () =>
          parseHostnameAllowlist(
            bad,
            "MCP_ALLOWED_HOSTS",
            "production",
            localhostAllowedHostnames
          ),
        /empty hostname entry/,
        `Expected throw for: ${JSON.stringify(bad)}`
      );
    }
  });

  await test("3. Rejects schemes, ports, paths, queries, fragments, credentials, wildcards, and malformed entries", () => {
    const invalidEntries = [
      "https://mcp.example.com",
      "http://mcp.example.com",
      "mcp.example.com:4100",
      "mcp.example.com/mcp",
      "mcp.example.com?foo=bar",
      "mcp.example.com#hash",
      "user@mcp.example.com",
      "*.example.com",
      "*",
      "bad host.com",
      "mcp.example.com\n",
      "",
    ];
    for (const entry of invalidEntries) {
      assert.throws(
        () => parseHostnameEntry(entry, "MCP_ALLOWED_HOSTS"),
        undefined,
        `Expected parseHostnameEntry to reject: ${JSON.stringify(entry)}`
      );
    }
  });

  await test("4. Requires explicit allowlist in production and uses localhost defaults in dev/test", () => {
    for (const empty of [undefined, "", "   "]) {
      assert.throws(
        () =>
          parseHostnameAllowlist(
            empty,
            "MCP_ALLOWED_HOSTS",
            "production",
            localhostAllowedHostnames
          ),
        /required when NODE_ENV is production/
      );
      assert.throws(
        () =>
          parseHostnameAllowlist(
            empty,
            "MCP_ALLOWED_ORIGINS",
            "production",
            localhostAllowedOrigins
          ),
        /required when NODE_ENV is production/
      );
    }

    assert.deepEqual(
      [
        ...parseHostnameAllowlist(
          undefined,
          "MCP_ALLOWED_HOSTS",
          "development",
          localhostAllowedHostnames
        ),
      ],
      localhostAllowedHostnames()
    );
    assert.deepEqual(
      [
        ...parseHostnameAllowlist(
          undefined,
          "MCP_ALLOWED_ORIGINS",
          "test",
          localhostAllowedOrigins
        ),
      ],
      localhostAllowedOrigins()
    );
  });

  // --- createHostOriginValidationMiddleware ---

  const middleware = createHostOriginValidationMiddleware(
    ["mcp.railway.internal", "mcp-public.up.railway.app"],
    ["genie-web.railway.internal", "inspector.example.com"]
  );

  await test("5. Allows requests with an allowlisted Host header and no Origin header", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({ host: "mcp-public.up.railway.app" }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, true);
    assert.equal(state.ended, false);
  });

  await test("6. Matches Host and Origin hostnames port-agnostically", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({
        host: "mcp-public.up.railway.app:443",
        origin: "https://inspector.example.com:8443",
      }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, true);
    assert.equal(state.ended, false);
  });

  await test("7. Rejects arbitrary untrusted Host header with HTTP 403", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({ host: "evil.example.com" }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, false);
    assert.equal(state.statusCode, 403);
    assert.match(state.body, /Invalid Host/);
  });

  await test("8. Rejects missing Host header with HTTP 403", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(createMockReq({}), res, () => {
      calledNext = true;
    });
    assert.equal(calledNext, false);
    assert.equal(state.statusCode, 403);
    assert.match(state.body, /Missing Host header/);
  });

  await test("9. Allows requests with allowlisted Origin header", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({
        host: "mcp.railway.internal",
        origin: "http://genie-web.railway.internal",
      }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, true);
    assert.equal(state.ended, false);
  });

  await test("10. Rejects disallowed Origin header with HTTP 403", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({
        host: "mcp-public.up.railway.app",
        origin: "https://evil.example.com",
      }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, false);
    assert.equal(state.statusCode, 403);
    assert.match(state.body, /Invalid Origin/);
  });

  await test("11. Rejects literal opaque Origin: null with HTTP 403", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({
        host: "mcp-public.up.railway.app",
        origin: "null",
      }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, false);
    assert.equal(state.statusCode, 403);
    assert.match(state.body, /Invalid Origin header/);
  });

  await test("12. Allows empty Origin header when Host is valid", async () => {
    const { res, state } = createMockRes();
    let calledNext = false;
    await middleware(
      createMockReq({
        host: "mcp-public.up.railway.app",
        origin: "",
      }),
      res,
      () => {
        calledNext = true;
      }
    );
    assert.equal(calledNext, true);
    assert.equal(state.ended, false);
  });

  // --- Ephemeral Express route-order test (mirrors services/mcp-server/src/index.ts) ---

  await test("13. Route order: /health accepts unrelated Host while /mcp rejects untrusted Host", async () => {
    const app = express();
    app.disable("x-powered-by");

    app.get("/health", (_req, res) => {
      res.status(200).json({ status: "ok", service: "zuvi-mcp-server" });
    });

    app.all(
      "/mcp",
      createHostOriginValidationMiddleware(
        ["mcp.railway.internal", "mcp-public.up.railway.app"],
        ["genie-web.railway.internal"]
      ),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );

    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, "127.0.0.1", () => resolve(s));
    });

    try {
      const address = server.address();
      assert.ok(address && typeof address !== "string");
      const port = address.port;

      const healthRes = await httpProbe(port, "GET", "/health", {
        Host: "healthcheck.railway.app",
      });
      assert.equal(healthRes.status, 200);
      assert.match(healthRes.body, /"status":"ok"/);

      const blockedMcpRes = await httpProbe(port, "POST", "/mcp", {
        Host: "untrusted.example.com",
        "Content-Type": "application/json",
      });
      assert.equal(blockedMcpRes.status, 403);
      assert.match(blockedMcpRes.body, /Invalid Host/);

      const allowedMcpRes = await httpProbe(port, "POST", "/mcp", {
        Host: "mcp-public.up.railway.app",
        "Content-Type": "application/json",
      });
      assert.equal(allowedMcpRes.status, 200);
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    }
  });

  completed = true;
  console.log(`MCP_HOST_ORIGIN_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
