import assert from "node:assert/strict";
import {
  dishIdSchema,
  dishSearchQuerySchema,
  extractQueryRecord,
  formatPriceBand,
  menuQuerySchema,
  restaurantIdSchema,
  restaurantQuerySchema,
} from "../../apps/genie-web/src/lib/schemas/catalog.ts";

let total = 0;
let passed = 0;
let finished = false;

process.on("beforeExit", () => {
  if (!finished || passed !== total || total === 0) {
    console.error(`[phase64-catalog-schemas] INCOMPLETE: ${passed}/${total}`);
    process.exitCode = 1;
  }
});

function runTest(name: string, fn: () => void) {
  total += 1;
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Phase 6.4 catalog schema unit tests...");

runTest("restaurant and dish ID schemas block traversal, SQLi chars, and overlong IDs", () => {
  assert.equal(restaurantIdSchema.safeParse("R001").success, true);
  assert.equal(dishIdSchema.safeParse("D0001").success, true);
  assert.equal(restaurantIdSchema.safeParse("../admin").success, false);
  assert.equal(restaurantIdSchema.safeParse("R001' OR 1=1").success, false);
  assert.equal(dishIdSchema.safeParse("D0001;DROP").success, false);
  assert.equal(restaurantIdSchema.safeParse("ABCDEFGHIJK").success, false);
});

runTest("restaurantQuerySchema validates bounds, pagination, and rejects unknown keys", () => {
  assert.equal(
    restaurantQuerySchema.safeParse({
      city: "Bengaluru",
      cuisine: "South Indian",
      minRating: "4.2",
      isOpen: "true",
      maxPriceBand: "3",
      page: "1",
      limit: "12",
      sortBy: "rating",
    }).success,
    true
  );
  assert.equal(restaurantQuerySchema.safeParse({ limit: "500" }).success, false);
  assert.equal(restaurantQuerySchema.safeParse({ minRating: "6" }).success, false);
  assert.equal(restaurantQuerySchema.safeParse({ evilParam: "1" }).success, false);
});

runTest("menuQuerySchema and dishSearchQuerySchema enforce ranges and allergen format", () => {
  assert.equal(
    menuQuerySchema.safeParse({
      vegType: "veg",
      jainFriendly: "true",
      minPrice: "100",
      maxPrice: "400",
      minSpice: "1",
      maxSpice: "3",
      excludeAllergen: "peanut,tree_nut",
      includeUnknownAllergens: "false",
    }).success,
    true
  );
  assert.equal(menuQuerySchema.safeParse({ minPrice: "500", maxPrice: "100" }).success, false);
  assert.equal(menuQuerySchema.safeParse({ minSpice: "4", maxSpice: "1" }).success, false);
  assert.equal(menuQuerySchema.safeParse({ excludeAllergen: "peanut;drop" }).success, false);
  assert.equal(
    dishSearchQuerySchema.safeParse({ restaurantId: "R001", city: "Mumbai", limit: "24" }).success,
    true
  );
  assert.equal(dishSearchQuerySchema.safeParse({ limit: "999" }).success, false);
});

runTest("extractQueryRecord omits blanks and formatPriceBand clamps safely", () => {
  const sp = new URLSearchParams("city=Bengaluru&q=&limit=12");
  assert.deepEqual(extractQueryRecord(sp), { city: "Bengaluru", limit: "12" });
  assert.equal(formatPriceBand(0), "₹");
  assert.equal(formatPriceBand(2), "₹₹");
  assert.equal(formatPriceBand(9), "₹₹₹₹");
});

finished = true;
console.log(`\nSUMMARY: ${passed}/${total} passed`);
