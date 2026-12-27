import assert from "node:assert/strict";
import {
  addCartItemSchema,
  confirmOrderSchema,
  createPreviewSchema,
  passportIdSchema,
  updateCartItemSchema,
} from "../../apps/genie-web/src/lib/schemas/commerce.ts";

let total = 0;
let passed = 0;
let finished = false;

process.on("beforeExit", () => {
  if (!finished || passed !== total || total === 0) {
    console.error(`[phase65-commerce-schemas] INCOMPLETE: ${passed}/${total}`);
    process.exitCode = 1;
  }
});

function runTest(name: string, fn: () => void) {
  total += 1;
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Phase 6.5 commerce schema unit tests...");

runTest("addCartItemSchema strictly rejects client-supplied price, total, and userId", () => {
  assert.equal(addCartItemSchema.safeParse({ dishId: "D0003", quantity: 2 }).success, true);
  assert.equal(addCartItemSchema.safeParse({ dishId: "D0003", quantity: 1, price: 1 }).success, false);
  assert.equal(addCartItemSchema.safeParse({ dishId: "D0003", quantity: 1, userId: "evil" }).success, false);
  assert.equal(addCartItemSchema.safeParse({ dishId: "D0003", quantity: 0 }).success, false);
  assert.equal(addCartItemSchema.safeParse({ dishId: "D0003", quantity: 100 }).success, false);
  assert.equal(addCartItemSchema.safeParse({ dishId: "../x", quantity: 1 }).success, false);
});

runTest("updateCartItemSchema enforces quantity bounds 1..99", () => {
  assert.equal(updateCartItemSchema.safeParse({ quantity: 1 }).success, true);
  assert.equal(updateCartItemSchema.safeParse({ quantity: 99 }).success, true);
  assert.equal(updateCartItemSchema.safeParse({ quantity: 0 }).success, false);
  assert.equal(updateCartItemSchema.safeParse({ quantity: 1.5 }).success, false);
  assert.equal(updateCartItemSchema.safeParse({ quantity: 100 }).success, false);
});

runTest("createPreviewSchema accepts optional UUID and rejects unknown fields", () => {
  assert.equal(createPreviewSchema.safeParse({}).success, true);
  assert.equal(
    createPreviewSchema.safeParse({ addressId: "123e4567-e89b-12d3-a456-426614174000" }).success,
    true
  );
  assert.equal(createPreviewSchema.safeParse({ addressId: "bad-id" }).success, false);
  assert.equal(createPreviewSchema.safeParse({ total: 10 }).success, false);
});

runTest("confirmOrderSchema requires confirmationId and rejects extra fields", () => {
  assert.equal(confirmOrderSchema.safeParse({ confirmationId: "zvc_abc123" }).success, true);
  assert.equal(confirmOrderSchema.safeParse({ confirmationId: "zvc_abc123", extraConfirmed: true }).success, true);
  assert.equal(confirmOrderSchema.safeParse({ confirmationId: "" }).success, false);
  assert.equal(confirmOrderSchema.safeParse({ confirmationId: "zvc_abc", bypassSafety: true }).success, false);
});

runTest("passportIdSchema rejects traversal and invalid chars", () => {
  assert.equal(passportIdSchema.safeParse("oap_abc123_XYZ").success, true);
  assert.equal(passportIdSchema.safeParse("../secret").success, false);
  assert.equal(passportIdSchema.safeParse("oap;drop").success, false);
});

finished = true;
console.log(`\nSUMMARY: ${passed}/${total} passed`);
