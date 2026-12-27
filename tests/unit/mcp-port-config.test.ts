import assert from "node:assert/strict";
import { resolveMcpPort } from "../../services/mcp-server/src/config/env.js";

const EXPECTED_TESTS = 6;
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

function test(name: string, fn: () => void): void {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("1. Defaults to 4100 when neither MCP_PORT nor PORT is set", () => {
  assert.equal(resolveMcpPort(undefined, undefined), 4100);
  assert.equal(resolveMcpPort("", "   "), 4100);
});

test("2. Honors MCP_PORT when only MCP_PORT is set", () => {
  assert.equal(resolveMcpPort("4200", undefined), 4200);
});

test("3. Falls back to PORT when MCP_PORT is unset", () => {
  assert.equal(resolveMcpPort(undefined, "4500"), 4500);
  assert.equal(resolveMcpPort("", "8080"), 8080);
});

test("4. Accepts matching MCP_PORT and PORT", () => {
  assert.equal(resolveMcpPort("4100", "4100"), 4100);
});

test("5. Rejects mismatched MCP_PORT and PORT", () => {
  assert.throws(
    () => resolveMcpPort("4100", "8080"),
    /MCP_PORT and PORT must match when both are set/
  );
});

test("6. Rejects invalid MCP_PORT or PORT values", () => {
  assert.throws(() => resolveMcpPort("abc", undefined), /MCP_PORT must be a positive integer/);
  assert.throws(() => resolveMcpPort("0", undefined), /MCP_PORT must be between 1 and 65535/);
  assert.throws(() => resolveMcpPort(undefined, "99999"), /PORT must be between 1 and 65535/);
  assert.throws(() => resolveMcpPort(undefined, "not-a-port"), /PORT must be a positive integer/);
});

completed = true;
console.log(`MCP_PORT_CONFIG_TESTS_SUMMARY: ${passed}/${EXPECTED_TESTS} passed`);
