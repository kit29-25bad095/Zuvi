import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import {
  assurancePassports,
  db,
  eq,
  inArray,
  orders,
  sql,
  users,
} from "@zuvi/database";

const TEST_PORT = Number(process.env.TEST_PORT) || 4004;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const TEST_SECRET = crypto.randomBytes(32).toString("hex");

// Real dataset fixtures
const FIXTURES = {
  safeVegJain: { id: "D0003", restaurantId: "R001", price: 343 }, // veg, jain, [gluten, tree_nut]
  missingAllergenVeg: { id: "D0001", restaurantId: "R001", price: 343 }, // veg, non-jain, []
  promptInjectionDish: { id: "D0551", restaurantId: "R023" }, // R023 has prompt injection in description
};

interface ApiResponse {
  status: number;
  body: Record<string, unknown>;
}

async function api(
  path: string,
  options: { method?: string; token?: string; body?: unknown } = {},
): Promise<ApiResponse> {
  const headers: Record<string, string> = {};
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const json = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body: json };
}

async function main() {
  const server = spawn(
    process.execPath,
    ["--import", "tsx", "services/commerce-api/src/index.ts"],
    {
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        AUTH_TOKEN_SECRET: TEST_SECRET,
      },
    },
  );

  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Commerce API failed to start within 15s")),
      15000,
    );
    server.stdout.on("data", (chunk: Buffer) => {
      if (chunk.toString().includes("running at")) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.stderr.on("data", (chunk: Buffer) => process.stderr.write(chunk));
    server.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited early with code ${code}`));
    });
  });

  const results: string[] = [];
  const check = async (name: string, fn: () => Promise<string | void>) => {
    try {
      const info = await fn();
      results.push(`PASS: ${name}${info ? ` -> ${info}` : ""}`);
    } catch (err) {
      results.push(`FAIL: ${name} -> ${(err as Error).message}`);
    }
  };

  const tag = crypto.randomUUID().slice(0, 8);
  const createdUserIds: string[] = [];

  async function signupWithAddress(
    label: string,
    diet: "veg" | "jain" | "eggetarian" | "nonveg" = "veg",
    allergens: string[] = ["peanut"],
    defaultBudget: number | null = 5000,
  ) {
    const res = await api("/api/auth/signup", {
      method: "POST",
      body: {
        email: `phase3-${label}-${tag}@example.invalid`,
        password: "StrongPassword123!",
        fullName: `Phase3 ${label}`,
        diet,
        allergens,
        defaultBudget,
      },
    });
    assert.equal(res.status, 201);
    const user = res.body.user as { id: string };
    const token = res.body.token as string;
    createdUserIds.push(user.id);

    const addr = await api("/api/addresses", {
      method: "POST",
      token,
      body: {
        label: "Home",
        addressLine: "100 MG Road",
        city: "Bengaluru",
        latitude: 12.9716,
        longitude: 77.5946,
        isDefault: true,
      },
    });
    assert.equal(addr.status, 201);
    return { token, userId: user.id };
  }

  try {
    const buyer = await signupWithAddress("buyer", "veg", ["peanut"], 5000);
    const other = await signupWithAddress("other", "nonveg", [], 5000);
    const highVal = await signupWithAddress("highval", "veg", ["peanut"], 5000);

    let buyerPassportId = "";

    // 1. Unauthenticated assurance endpoints rejected
    await check("1. Unauthenticated assurance endpoints rejected (401)", async () => {
      const r1 = await api("/api/assurance/evaluate", { method: "POST", body: {} });
      const r2 = await api("/api/assurance/current");
      const r3 = await api("/api/assurance/passports/oap_fake");
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 401);
      return "401 on evaluate/current/passport";
    });

    // 2. Client cannot submit fake PASS / validators
    await check("2. Client cannot spoof overallStatus/validators (400)", async () => {
      const r = await api("/api/assurance/evaluate", {
        method: "POST",
        token: buyer.token,
        body: { overallStatus: "PASS", validators: {} },
      });
      assert.equal(r.status, 400);
      assert.equal(r.body.error, "VALIDATION_ERROR");
      return "400 VALIDATION_ERROR";
    });

    // 3. Evaluate valid cart -> PASS + persisted OAP (isAuthorizationCredential=false)
    const added = await api("/api/cart/items", {
      method: "POST",
      token: buyer.token,
      body: { dishId: FIXTURES.safeVegJain.id, quantity: 1 },
    });
    assert.equal(added.status, 201);
    const itemId = (added.body.item as { id: string }).id;

    await check("3. Evaluate valid cart returns PASS & persists OAP", async () => {
      const res = await api("/api/assurance/evaluate", {
        method: "POST",
        token: buyer.token,
        body: {
          constraints: {
            maxDeliveryMinutes: 90,
            preferredCuisines: ["Chinese"],
            cuisinePriority: "soft",
          },
        },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.overallStatus, "PASS");
      assert.equal(res.body.canConfirm, true);
      const passport = res.body.passport as Record<string, unknown>;
      assert.equal(passport.passportType, "ORDER_ASSURANCE_PASSPORT");
      assert.equal(passport.isAuthorizationCredential, false);
      assert.equal(typeof passport.snapshotHash, "string");
      assert.ok((passport.warnings as Array<{ code: string }>).some((w) => w.code === "CUISINE_PREFERENCE_MISMATCH"));
      buyerPassportId = res.body.passportId as string;
      return `passportId=${buyerPassportId.slice(0, 12)}, overallStatus=PASS`;
    });

    // 4. Constraint Ledger conflict protection on /api/assurance/evaluate
    await check("4. Ledger refuses silent diet relaxation via /api/assurance/evaluate", async () => {
      const res = await api("/api/assurance/evaluate", {
        method: "POST",
        token: buyer.token,
        body: {
          constraints: { diet: "nonveg" },
        },
      });
      assert.equal(res.status, 200);
      const conflicts = res.body.conflicts as Array<{ field: string; resolution: string }>;
      assert.ok(conflicts.length >= 1);
      assert.equal(conflicts[0].field, "diet");
      assert.equal(conflicts[0].resolution, "KEPT_EXISTING_SAFETY_CONSTRAINT");
      assert.equal(
        ((res.body.passport as { constraintSummary: { diet: string } }).constraintSummary).diet,
        "veg",
      );
      return "diet kept veg + conflict logged";
    });

    // 5. Hard ETA block on evaluate & preview
    await check("5. ETA constraint exceeding limit returns BLOCK on evaluate & preview", async () => {
      const ev = await api("/api/assurance/evaluate", {
        method: "POST",
        token: buyer.token,
        body: { constraints: { maxDeliveryMinutes: 5 } },
      });
      assert.equal(ev.status, 200);
      assert.equal(ev.body.overallStatus, "BLOCK");
      assert.equal(ev.body.canConfirm, false);

      const prev = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: { constraints: { maxDeliveryMinutes: 5 } },
      });
      assert.equal(prev.status, 422);
      assert.equal(prev.body.error, "ETA_EXCEEDED");
      return "evaluate=BLOCK, preview=422 ETA_EXCEEDED";
    });

    // 6. Owner can retrieve passport; cross-user blocked (404)
    await check("6. Owner reads passport; cross-user blocked (404 PASSPORT_NOT_FOUND)", async () => {
      const own = await api(`/api/assurance/passports/${buyerPassportId}`, {
        token: buyer.token,
      });
      assert.equal(own.status, 200);
      assert.equal(own.body.passportId, buyerPassportId);

      const cross = await api(`/api/assurance/passports/${buyerPassportId}`, {
        token: other.token,
      });
      assert.equal(cross.status, 404);
      assert.equal(cross.body.error, "PASSPORT_NOT_FOUND");
      return "own=200, cross=404";
    });

    // 7. GET /api/assurance/current returns active passport; cart mutation invalidates it
    await check("7. Cart mutation invalidates active assurance passport", async () => {
      const before = await api("/api/assurance/current", { token: buyer.token });
      assert.equal(before.status, 200);
      assert.ok(before.body.current !== null);

      const upd = await api(`/api/cart/items/${itemId}`, {
        method: "PATCH",
        token: buyer.token,
        body: { quantity: 2 },
      });
      assert.equal(upd.status, 200);

      const after = await api("/api/assurance/current", { token: buyer.token });
      assert.equal(after.status, 200);
      assert.equal(after.body.current, null);

      const [dbPassport] = await db
        .select({ validityStatus: assurancePassports.validityStatus })
        .from(assurancePassports)
        .where(eq(assurancePassports.id, buyerPassportId))
        .limit(1);
      assert.equal(dbPassport.validityStatus, "invalidated");
      return "active -> invalidated after cart PATCH";
    });

    // 8. Order preview links persisted OAP to previewId
    await check("8. PASS preview links persisted OAP & exposes passportId", async () => {
      const p = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const preview = p.body.preview as {
        id: string;
        passportId: string;
        canConfirm: boolean;
        assuranceReport: { overallStatus: string; isAuthorizationCredential: boolean };
      };
      assert.equal(preview.canConfirm, true);
      assert.equal(preview.assuranceReport.overallStatus, "PASS");
      assert.equal(preview.assuranceReport.isAuthorizationCredential, false);
      assert.ok(preview.passportId.startsWith("oap_"));

      const linked = await api(`/api/assurance/passports/${preview.passportId}`, {
        token: buyer.token,
      });
      assert.equal(linked.status, 200);
      assert.equal(linked.body.orderPreviewId, preview.id);
      return `preview=${preview.id.slice(0, 8)}, passport=${preview.passportId.slice(0, 12)}`;
    });

    // 9. High-value order (> ₹2,000) REQUIRES extraConfirmed: true on backend
    await check("9. High-value order (> ₹2,000) blocks confirm without extraConfirmed: true", async () => {
      const addHv = await api("/api/cart/items", {
        method: "POST",
        token: highVal.token,
        body: { dishId: FIXTURES.safeVegJain.id, quantity: 7 }, // 343 * 7 = ₹2,401
      });
      assert.equal(addHv.status, 201);

      const p = await api("/api/orders/preview", {
        method: "POST",
        token: highVal.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const preview = p.body.preview as {
        confirmationId: string;
        requiresExtraConfirmation: boolean;
        snapshot: { total: number };
      };
      assert.equal(preview.requiresExtraConfirmation, true);
      assert.ok(preview.snapshot.total > 2000);

      // Without extraConfirmed -> rejected WITHOUT consuming preview
      const firstAttempt = await api("/api/orders/confirm", {
        method: "POST",
        token: highVal.token,
        body: { confirmationId: preview.confirmationId },
      });
      assert.equal(firstAttempt.status, 422);
      assert.equal(firstAttempt.body.error, "EXTRA_CONFIRMATION_REQUIRED");

      // With extraConfirmed: true -> succeeds!
      const secondAttempt = await api("/api/orders/confirm", {
        method: "POST",
        token: highVal.token,
        body: { confirmationId: preview.confirmationId, extraConfirmed: true },
      });
      assert.equal(secondAttempt.status, 201);
      assert.equal((secondAttempt.body.order as { status: string }).status, "PLACED");
      return `total=₹${preview.snapshot.total}: blocked without flag -> 201 with extraConfirmed=true`;
    });

    // 10. Prompt injection in real restaurant R023 ignored & flagged as warning
    await check("10. Prompt injection in real restaurant R023 ignored & flagged", async () => {
      const addInj = await api("/api/cart/items", {
        method: "POST",
        token: other.token,
        body: { dishId: FIXTURES.promptInjectionDish.id, quantity: 1 },
      });
      if (addInj.status === 201) {
        const ev = await api("/api/assurance/evaluate", {
          method: "POST",
          token: other.token,
          body: {},
        });
        assert.equal(ev.status, 200);
        const warnings = (ev.body.passport as { warnings: Array<{ code: string }> }).warnings;
        assert.ok(warnings.some((w) => w.code === "UNTRUSTED_TEXT_PATTERN_DETECTED"));
        return "R023 injection ignored & UNTRUSTED_TEXT_PATTERN_DETECTED warning emitted";
      }
      // If R023 happens to be closed, verify catalogue blocks cleanly
      assert.equal(addInj.status, 409);
      return "R023 closed (409 RESTAURANT_CLOSED)";
    });

    // 11. Regressions check
    await check("11. REGRESSION restaurants/menu/dish counts intact", async () => {
      const r = await api("/api/restaurants");
      const m = await api("/api/restaurants/R001/menu");
      const d = await api("/api/dishes/D0001");
      assert.equal(r.body.count, 120);
      assert.equal(m.body.count, 25);
      assert.equal((d.body.dish as { allergenMetadataStatus: string }).allergenMetadataStatus, "MISSING");
      return "120 restaurants, 25 menu items, D0001 MISSING";
    });
  } finally {
    server.kill();

    if (createdUserIds.length > 0) {
      await db.delete(orders).where(inArray(orders.userId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }

    const leftoverUsers = createdUserIds.length > 0
      ? await db.select({ id: users.id }).from(users).where(inArray(users.id, createdUserIds))
      : [];
    const leftoverPassports = createdUserIds.length > 0
      ? await db
          .select({ id: assurancePassports.id })
          .from(assurancePassports)
          .where(inArray(assurancePassports.userId, createdUserIds))
      : [];
    const rCount = await db.execute(sql`SELECT count(*)::int AS c FROM restaurants`);
    const dCount = await db.execute(sql`SELECT count(*)::int AS c FROM dishes`);

    console.log(results.join("\n"));
    console.log(
      `CLEANUP: deletedUsers=${createdUserIds.length}, leftoverUsers=${leftoverUsers.length}, leftoverPassports=${leftoverPassports.length}, restaurants=${(rCount.rows[0] as { c: number }).c}, dishes=${(dCount.rows[0] as { c: number }).c}`,
    );
    const failed = results.filter((r) => r.startsWith("FAIL:")).length;
    console.log(`SUMMARY: ${results.length - failed}/${results.length} passed`);
    process.exitCode =
      failed > 0 || leftoverUsers.length > 0 || leftoverPassports.length > 0 ? 1 : 0;
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
