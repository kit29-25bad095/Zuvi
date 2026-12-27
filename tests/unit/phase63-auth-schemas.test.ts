import assert from "node:assert/strict";
import {
  allergensArraySchema,
  createAddressSchema,
  deleteRestrictionQuerySchema,
  getRemovedAllergens,
  isDietRelaxation,
  loginSchema,
  sanitizeRedirectPath,
  signupSchema,
  spicePreferenceInputSchema,
  updateLedgerSchema,
  updateProfileSchema,
} from "../../apps/genie-web/src/lib/schemas/account.ts";
import { isSafeSameOriginRequest } from "../../apps/genie-web/src/lib/session.ts";

let total = 0;
let passed = 0;
let finished = false;

process.on("beforeExit", () => {
  if (!finished || passed !== total || total === 0) {
    console.error(`[phase63-auth-schemas] INCOMPLETE: ${passed}/${total} finished=${finished}`);
    process.exitCode = 1;
  }
});

function runTest(name: string, fn: () => void) {
  total += 1;
  fn();
  passed += 1;
  console.log(`  PASS  ${name}`);
}

console.log("Running Phase 6.3 auth/CSRF/schema unit tests...");

runTest("isSafeSameOriginRequest allows safe read methods", () => {
  assert.equal(isSafeSameOriginRequest(new Request("http://localhost:3000/api/profile")), true);
});

runTest("isSafeSameOriginRequest accepts matching Origin + Host on mutations", () => {
  const req = new Request("http://localhost:3000/api/profile", {
    method: "PATCH",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      "sec-fetch-site": "same-origin",
    },
  });
  assert.equal(isSafeSameOriginRequest(req), true);
});

runTest("isSafeSameOriginRequest rejects missing Origin, cross-origin Origin, port mismatch, and cross-site Fetch Metadata", () => {
  assert.equal(
    isSafeSameOriginRequest(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { host: "localhost:3000" },
      })
    ),
    false
  );
  assert.equal(
    isSafeSameOriginRequest(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { host: "localhost:3000", origin: "https://evil.example" },
      })
    ),
    false
  );
  assert.equal(
    isSafeSameOriginRequest(
      new Request("http://localhost:3000/api/auth/login", {
        method: "POST",
        headers: { host: "localhost:3000", origin: "http://localhost:4000" },
      })
    ),
    false
  );
  assert.equal(
    isSafeSameOriginRequest(
      new Request("http://localhost:3000/api/auth/logout", {
        method: "POST",
        headers: {
          host: "localhost:3000",
          origin: "http://localhost:3000",
          "sec-fetch-site": "cross-site",
        },
      })
    ),
    false
  );
});

runTest("sanitizeRedirectPath blocks open redirects and preserves safe internal paths", () => {
  assert.equal(sanitizeRedirectPath("/preferences"), "/preferences");
  assert.equal(sanitizeRedirectPath("/account?tab=addresses"), "/account?tab=addresses");
  assert.equal(sanitizeRedirectPath("https://evil.example"), "/account");
  assert.equal(sanitizeRedirectPath("//evil.example/path"), "/account");
  assert.equal(sanitizeRedirectPath("/\\evil.example"), "/account");
  assert.equal(sanitizeRedirectPath("javascript:alert(1)"), "/account");
  assert.equal(sanitizeRedirectPath(null), "/account");
});

runTest("diet relaxation and removed allergen detectors catch safety loosening", () => {
  assert.equal(isDietRelaxation("jain", "veg"), true);
  assert.equal(isDietRelaxation("veg", "nonveg"), true);
  assert.equal(isDietRelaxation("nonveg", "veg"), false);
  assert.equal(isDietRelaxation("veg", "jain"), false);
  assert.deepEqual(getRemovedAllergens(["peanut", "dairy"], ["dairy"]), ["peanut"]);
  assert.deepEqual(getRemovedAllergens(["peanut"], ["peanut", "soy"]), []);
});

runTest("signup/login/profile schemas enforce strict backend rules", () => {
  assert.equal(signupSchema.safeParse({ email: "a@b.com", password: "short" }).success, false);
  assert.equal(signupSchema.safeParse({ email: "a@b.com", password: "password123", userId: "x" }).success, false);
  assert.equal(signupSchema.safeParse({ email: "a@b.com", password: "password123", diet: "jain", allergens: ["peanut"] }).success, true);
  assert.equal(loginSchema.safeParse({ email: "a@b.com", password: "x" }).success, true);
  assert.equal(updateProfileSchema.safeParse({}).success, false);
  assert.equal(allergensArraySchema.safeParse(["invalid-char!"]).success, false);
});

runTest("address and constraint ledger schemas enforce bounds and positive versions", () => {
  assert.equal(
    createAddressSchema.safeParse({
      addressLine: "12 MG Road",
      city: "Bengaluru",
      latitude: 95,
      longitude: 77.5,
    }).success,
    false
  );
  assert.equal(spicePreferenceInputSchema.safeParse({ min: 4, max: 2 }).success, false);
  assert.equal(updateLedgerSchema.safeParse({ expectedVersion: 0 }).success, false);
  assert.equal(deleteRestrictionQuerySchema.safeParse({ expectedVersion: "abc" }).success, false);
  assert.equal(deleteRestrictionQuerySchema.safeParse({ expectedVersion: "0" }).success, false);
  assert.equal(deleteRestrictionQuerySchema.safeParse({ expectedVersion: "3", explicitSafetyOverride: "true" }).success, true);
});

finished = true;
console.log(`\nSUMMARY: ${passed}/${total} passed`);
