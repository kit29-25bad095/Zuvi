import assert from "node:assert/strict";
import {
  getOrderStatusLabel,
  isKnownLifecycleStage,
  listOrdersQuerySchema,
  ORDER_LIFECYCLE_STAGES,
  orderStatusFilterSchema,
} from "../../apps/genie-web/src/lib/schemas/orders.ts";

let total = 0;
let passed = 0;
let finished = false;

process.on("beforeExit", () => {
  if (!finished || passed !== total || total === 0) {
    console.error(`[phase66-orders-schemas] INCOMPLETE: ${passed}/${total}`);
    process.exitCode = 1;
  }
});

function runTest(name: string, fn: () => void) {
  total += 1;
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Phase 6.6 orders/tracking schema unit tests...");

runTest("lifecycle stages match backend contract order", () => {
  assert.deepEqual(ORDER_LIFECYCLE_STAGES, [
    "PLACED",
    "ACCEPTED",
    "PREPARING",
    "OUT_FOR_DELIVERY",
    "DELIVERED",
  ]);
  assert.equal(isKnownLifecycleStage("PLACED"), true);
  assert.equal(isKnownLifecycleStage("DELIVERED"), true);
  assert.equal(isKnownLifecycleStage("CANCELLED"), false);
  assert.equal(isKnownLifecycleStage("FUTURE_CUSTOM_STATE"), false);
});

runTest("getOrderStatusLabel formats known and unexpected statuses safely", () => {
  assert.equal(getOrderStatusLabel("PLACED"), "Placed");
  assert.equal(getOrderStatusLabel("OUT_FOR_DELIVERY"), "Out for delivery");
  assert.equal(getOrderStatusLabel("CANCELLED"), "Cancelled");
  assert.equal(getOrderStatusLabel("READY_FOR_PICKUP"), "READY FOR PICKUP");
  assert.equal(getOrderStatusLabel(""), "Unknown");
});

runTest("orderStatusFilterSchema normalizes case and rejects invalid values", () => {
  assert.equal(orderStatusFilterSchema.safeParse("placed").data, "PLACED");
  assert.equal(orderStatusFilterSchema.safeParse("cancelled").data, "CANCELLED");
  assert.equal(orderStatusFilterSchema.safeParse("BOGUS").success, false);
});

runTest("listOrdersQuerySchema enforces pagination bounds and rejects unknown keys", () => {
  assert.equal(
    listOrdersQuerySchema.safeParse({ status: "accepted", page: "2", limit: "20" }).success,
    true
  );
  assert.equal(listOrdersQuerySchema.safeParse({ page: "0" }).success, false);
  assert.equal(listOrdersQuerySchema.safeParse({ limit: "200" }).success, false);
  assert.equal(listOrdersQuerySchema.safeParse({ userId: "spoof" }).success, false);
  assert.equal(listOrdersQuerySchema.safeParse({ page: "abc" }).success, false);
});

finished = true;
console.log(`\nSUMMARY: ${passed}/${total} passed`);
