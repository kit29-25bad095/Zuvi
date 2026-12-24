import assert from "node:assert/strict";
import {
  createConstraintLedger,
  mergeConstraintLedger,
} from "../engine/constraint-ledger.js";
import { evaluateOrderAssurance } from "../engine/assurance.engine.js";
import { generateOrderAssurancePassport } from "../passport/passport.generator.js";
import type {
  AssuranceEvaluationInput,
  DishCandidate,
  RestaurantCandidate,
} from "../types/assurance.types.js";

const openRest: RestaurantCandidate = {
  id: "R001",
  name: "Chaat Hub 1",
  city: "Bengaluru",
  cuisine: "South Indian",
  description: "South Indian favourites.",
  rating: 4.7,
  openHours: "10:00-23:00",
  isOpen: true,
  priceBand: 2,
  lat: 12.9716,
  lng: 77.5946,
};

const safeDish: DishCandidate = {
  id: "D0003",
  restaurantId: "R001",
  name: "Rava Upma",
  vegType: "veg",
  jainFriendly: true,
  spiceLevel: 2,
  allergens: ["gluten", "tree_nut"],
  price: 343,
  prepMinutes: 12,
  rating: 4.6,
};

function makeInput(
  overrides: Partial<AssuranceEvaluationInput> = {},
): AssuranceEvaluationInput {
  return {
    userId: "user-1",
    cartId: "cart-1",
    restaurant: openRest,
    items: [{ dish: safeDish, dishId: safeDish.id, quantity: 1 }],
    address: {
      id: "addr-1",
      city: "Bengaluru",
      latitude: 12.975,
      longitude: 77.605,
    },
    ledger: createConstraintLedger({
      userId: "user-1",
      diet: "veg",
      declaredAllergens: ["peanut"],
      maxBudget: 500,
      maxDeliveryMinutes: 45,
    }),
    evaluatedAt: "2026-12-24T06:00:00.000Z",
    ...overrides,
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("Constraint Ledger preserves peanut allergy & veg diet when budget/cuisine change", () => {
  const base = createConstraintLedger({
    userId: "user-1",
    diet: "veg",
    declaredAllergens: ["peanut"],
    maxBudget: 300,
    maxDeliveryMinutes: 30,
  });

  const merged = mergeConstraintLedger(base, {
    maxBudget: 600,
    preferredCuisines: ["South Indian"],
  });

  assert.equal(merged.diet, "veg");
  assert.deepEqual(merged.declaredAllergens, ["peanut"]);
  assert.equal(merged.maxBudget, 600);
  assert.equal(merged.maxDeliveryMinutes, 30);
  assert.deepEqual(merged.preferredCuisines, ["south indian"]);
  assert.equal(merged.conflicts.length, 0);
});

test("Constraint Ledger refuses silent relaxation of diet/allergen and logs conflict", () => {
  const base = createConstraintLedger({
    userId: "user-1",
    diet: "jain",
    declaredAllergens: ["peanut", "dairy"],
  });

  const attempted = mergeConstraintLedger(base, {
    diet: "nonveg",
    declaredAllergens: [],
    removeAllergens: ["peanut"],
    jainRequired: false,
  });

  assert.equal(attempted.diet, "jain");
  assert.equal(attempted.jainRequired, true);
  assert.deepEqual(attempted.declaredAllergens.sort(), ["dairy", "peanut"]);
  assert.ok(attempted.conflicts.length >= 3);
  assert.ok(
    attempted.conflicts.every((c) => c.resolution === "KEPT_EXISTING_SAFETY_CONSTRAINT"),
  );
});

test("Constraint Ledger allows relaxation ONLY with explicitSafetyOverride=true", () => {
  const base = createConstraintLedger({
    userId: "user-1",
    diet: "veg",
    declaredAllergens: ["peanut"],
  });

  const overridden = mergeConstraintLedger(base, {
    diet: "nonveg",
    removeAllergens: ["peanut"],
    explicitSafetyOverride: true,
    source: "user_explicit",
  });

  assert.equal(overridden.diet, "nonveg");
  assert.deepEqual(overridden.declaredAllergens, []);
  assert.equal(overridden.conflicts.length, 0);
});

test("Engine executes all 6 validators and returns PASS when all pass", () => {
  const report = evaluateOrderAssurance(makeInput());
  assert.equal(report.overallStatus, "PASS");
  assert.equal(report.canConfirm, true);
  assert.deepEqual(Object.keys(report.validators).sort(), [
    "allergen",
    "budget",
    "catalogue",
    "diet",
    "eta",
    "preference",
  ]);
  assert.equal(report.blockingReasons.length, 0);
  assert.equal(report.uncertaintyReasons.length, 0);
});

test("Engine BLOCK overrides UNCERTAIN and PASS", () => {
  const report = evaluateOrderAssurance(
    makeInput({
      items: [
        { dish: { ...safeDish, id: "D1", allergens: [] }, dishId: "D1", quantity: 1 }, // UNCERTAIN
        { dish: { ...safeDish, id: "D2", vegType: "nonveg" }, dishId: "D2", quantity: 1 }, // BLOCK
      ],
    }),
  );
  assert.equal(report.overallStatus, "BLOCK");
  assert.equal(report.canConfirm, false);
  assert.ok(report.blockingReasons.length > 0);
  assert.ok(report.uncertaintyReasons.length > 0);
});

test("Engine UNCERTAIN prevents confirmation when no BLOCK exists", () => {
  const report = evaluateOrderAssurance(
    makeInput({
      items: [{ dish: { ...safeDish, allergens: [] }, dishId: "D0001", quantity: 1 }],
    }),
  );
  assert.equal(report.overallStatus, "UNCERTAIN");
  assert.equal(report.canConfirm, false);
  assert.equal(report.blockingReasons.length, 0);
  assert.ok(report.uncertaintyReasons.length > 0);
});

test("High-value order (> ₹2,000) sets requiresExtraConfirmation", () => {
  const ledger = createConstraintLedger({
    userId: "user-1",
    diet: "veg",
    declaredAllergens: ["peanut"],
    maxBudget: 5000,
  });
  const report = evaluateOrderAssurance(
    makeInput({
      ledger,
      items: [{ dish: safeDish, dishId: safeDish.id, quantity: 7 }], // 343 * 7 = ₹2,401
    }),
  );
  assert.equal(report.overallStatus, "PASS");
  assert.equal(report.requiresExtraConfirmation, true);
  assert.equal(report.pricing.total, 2401);
});

test("OAP generator is deterministic, non-credential, and includes integrity hash", () => {
  const input = makeInput();
  const report = evaluateOrderAssurance(input);
  const p1 = generateOrderAssurancePassport(input, report, "oap_fixed_1");
  const p2 = generateOrderAssurancePassport(input, report, "oap_fixed_1");

  assert.equal(p1.passportType, "ORDER_ASSURANCE_PASSPORT");
  assert.equal(p1.isAuthorizationCredential, false);
  assert.equal(p1.snapshotHash, p2.snapshotHash);
  assert.equal(p1.overallStatus, "PASS");
  assert.equal(p1.items.length, 1);
  assert.equal(p1.items[0].allergenMetadataStatus, "DECLARED");
});

console.log(`ENGINE_SUMMARY: ${passed}/${passed} passed`);
