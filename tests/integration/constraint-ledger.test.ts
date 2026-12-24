import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import {
  assurancePassports,
  db,
  eq,
  inArray,
  orderPreviews,
  orders,
  sql,
  userConstraintLedgers,
  users,
} from "@zuvi/database";

const TEST_PORT = Number(process.env.TEST_PORT) || 4005;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const TEST_SECRET = crypto.randomBytes(32).toString("hex");
const SAFE_DISH_ID = "D0003"; // R001, South Indian, Rava Upma, veg, jain, [gluten, tree_nut], ₹343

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

  async function signupWithAddress(label: string) {
    const res = await api("/api/auth/signup", {
      method: "POST",
      body: {
        email: `phase4-${label}-${tag}@example.invalid`,
        password: "StrongPassword123!",
        fullName: `Phase4 ${label}`,
        diet: "veg",
        allergens: ["peanut"],
        defaultBudget: 2000,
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
    const u1 = await signupWithAddress("user1");
    const u2 = await signupWithAddress("user2");

    // 1. Unauthenticated rejected
    await check("1. Unauthenticated /api/constraints rejected (401)", async () => {
      const r1 = await api("/api/constraints");
      const r2 = await api("/api/constraints", { method: "PATCH", body: { maxDeliveryMinutes: 30 } });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      return "401 on GET/PATCH";
    });

    // 2. Default ledger auto-created & composed with user_profiles
    let firstUpdatedAt = "";
    await check("2. Default persistent ledger auto-created & merged with user_profiles", async () => {
      const res = await api("/api/constraints", { token: u1.token });
      assert.equal(res.status, 200);
      assert.equal(res.body.ledgerVersion, 1);
      const ledger = res.body.ledger as Record<string, unknown>;
      assert.equal(ledger.diet, "veg");
      assert.deepEqual(ledger.declaredAllergens, ["peanut"]);
      assert.equal(ledger.maxBudget, 2000);
      assert.equal(ledger.cuisinePriority, "soft");
      firstUpdatedAt = ledger.updatedAt as string;
      return `v1, diet=veg, allergens=[peanut], budget=2000`;
    });

    // 3. Rejects client-supplied userId
    await check("3. Client-supplied userId rejected (400 VALIDATION_ERROR)", async () => {
      const res = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: { userId: u2.userId, maxDeliveryMinutes: 20 },
      });
      assert.equal(res.status, 400);
      assert.equal(res.body.error, "VALIDATION_ERROR");
      return "400 VALIDATION_ERROR";
    });

    // 4. Update constraints increments version & updates updated_at
    await check("4. Updating constraints persists & increments version (1 -> 2)", async () => {
      const upd = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: {
          expectedVersion: 1,
          maxDeliveryMinutes: 60,
          preferredCuisines: ["Chinese"],
          cuisinePriority: "soft",
          spicePreference: { min: 1, max: 4, priority: "soft" },
        },
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.body.previousVersion, 1);
      assert.equal(upd.body.ledgerVersion, 2);

      const get = await api("/api/constraints", { token: u1.token });
      const ledger = get.body.ledger as Record<string, unknown>;
      assert.equal(get.body.ledgerVersion, 2);
      assert.equal(ledger.maxDeliveryMinutes, 60);
      assert.deepEqual(ledger.preferredCuisines, ["chinese"]);
      assert.equal(ledger.cuisinePriority, "soft");
      assert.notEqual(ledger.updatedAt, firstUpdatedAt);
      return "v1 -> v2 persisted";
    });

    // 5. Optimistic concurrency rejects stale expectedVersion
    await check("5. Stale expectedVersion rejected (409 LEDGER_VERSION_CONFLICT)", async () => {
      const res = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: { expectedVersion: 1, maxDeliveryMinutes: 25 },
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, "LEDGER_VERSION_CONFLICT");
      return "409 LEDGER_VERSION_CONFLICT";
    });

    // 6. Conflicting safety update refused & recorded
    await check("6. Silent diet/allergen relaxation refused & conflict persisted", async () => {
      const res = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: { diet: "nonveg", removeAllergens: ["peanut"] },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.ledgerVersion, 3);
      const ledger = res.body.ledger as {
        diet: string;
        declaredAllergens: string[];
        conflicts: Array<{ field: string; resolution: string }>;
      };
      assert.equal(ledger.diet, "veg");
      assert.deepEqual(ledger.declaredAllergens, ["peanut"]);
      assert.ok(ledger.conflicts.length >= 2);
      return `v3, conflicts=${ledger.conflicts.length}, diet=veg preserved`;
    });

    // 7. Resolve conflicts clears conflicts & increments version
    await check("7. Resolve conflicts clears list & increments version (3 -> 4)", async () => {
      const res = await api("/api/constraints/conflicts/resolve", {
        method: "POST",
        token: u1.token,
        body: { expectedVersion: 3 },
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.ledgerVersion, 4);
      assert.deepEqual((res.body.ledger as { conflicts: unknown[] }).conflicts, []);
      return "v3 -> v4, conflicts cleared";
    });

    // Add valid dish for u1 (Rava Upma, South Indian)
    const added = await api("/api/cart/items", {
      method: "POST",
      token: u1.token,
      body: { dishId: SAFE_DISH_ID, quantity: 1 },
    });
    assert.equal(added.status, 201);

    // 8a. Soft cuisine mismatch -> PASS with warning + OAP includes ledgerVersion
    let previewIdV4 = "";
    let confirmIdV4 = "";
    let passportHashV4 = "";
    await check("8a & 11. Soft cuisine mismatch yields PASS+warning & OAP carries ledgerVersion", async () => {
      const prev = await api("/api/orders/preview", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(prev.status, 201);
      const p = prev.body.preview as {
        id: string;
        confirmationId: string;
        assuranceReport: {
          overallStatus: string;
          snapshotHash: string;
          constraintSummary: { ledgerVersion: number };
          warnings: Array<{ code: string }>;
        };
      };
      assert.equal(p.assuranceReport.overallStatus, "PASS");
      assert.equal(p.assuranceReport.constraintSummary.ledgerVersion, 4);
      assert.ok(p.assuranceReport.warnings.some((w) => w.code === "CUISINE_PREFERENCE_MISMATCH"));
      previewIdV4 = p.id;
      confirmIdV4 = p.confirmationId;
      passportHashV4 = p.assuranceReport.snapshotHash;
      return `v4 PASS, warning=CUISINE_PREFERENCE_MISMATCH, hash=${passportHashV4.slice(0, 10)}`;
    });

    // 8b & 12. Escalating cuisine to HARD invalidates preview & changes hash & BLOCKs new evaluation
    await check("8b & 12. Updating constraint to hard invalidates preview/passport & blocks OAE", async () => {
      const upd = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: { cuisinePriority: "hard" },
      });
      assert.equal(upd.status, 200);
      assert.equal(upd.body.ledgerVersion, 5);

      const [oldPrev] = await db
        .select({ status: orderPreviews.status })
        .from(orderPreviews)
        .where(eq(orderPreviews.id, previewIdV4))
        .limit(1);
      assert.equal(oldPrev.status, "invalidated");

      const confirmOld = await api("/api/orders/confirm", {
        method: "POST",
        token: u1.token,
        body: { confirmationId: confirmIdV4 },
      });
      assert.equal(confirmOld.status, 409);
      assert.equal(confirmOld.body.error, "PREVIEW_INVALIDATED");

      const ev = await api("/api/assurance/evaluate", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(ev.status, 200);
      assert.equal(ev.body.overallStatus, "BLOCK");
      const passport = ev.body.passport as {
        snapshotHash: string;
        constraintSummary: { ledgerVersion: number };
      };
      assert.equal(passport.constraintSummary.ledgerVersion, 5);
      assert.notEqual(passport.snapshotHash, passportHashV4);
      return "old preview invalidated, v5 BLOCK, snapshotHash changed";
    });

    // Switch cuisine back to soft before testing explicit restriction
    await api("/api/constraints", {
      method: "PATCH",
      token: u1.token,
      body: { cuisinePriority: "soft" },
    });

    // 9. Explicit hard restriction add, block, protected delete, override delete
    await check("9. Hard restriction blocks dish, rejects unprotected delete, allows override delete", async () => {
      const addedRst = await api("/api/constraints/restrictions", {
        method: "POST",
        token: u1.token,
        body: {
          type: "exclude_dish_keyword",
          value: "upma",
          priority: "hard",
        },
      });
      assert.equal(addedRst.status, 201);
      const restrictions = (addedRst.body.ledger as { explicitRestrictions: Array<{ id: string; value: string }> }).explicitRestrictions;
      const rstId = restrictions.find((r) => r.value === "upma")!.id;

      const blocked = await api("/api/orders/preview", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(blocked.status, 422);
      assert.equal(blocked.body.error, "EXPLICIT_RESTRICTION_VIOLATION");

      const refusedDel = await api(`/api/constraints/restrictions/${rstId}`, {
        method: "DELETE",
        token: u1.token,
      });
      assert.equal(refusedDel.status, 409);
      assert.equal(refusedDel.body.error, "HARD_CONSTRAINT_PROTECTED");

      const allowedDel = await api(
        `/api/constraints/restrictions/${rstId}?explicitSafetyOverride=true`,
        { method: "DELETE", token: u1.token },
      );
      assert.equal(allowedDel.status, 200);
      return `rst=${rstId} blocked->409 protected->200 removed`;
    });

    // Targeted test for Issue 2: strict expectedVersion query param validation on DELETE
    await check("Issue 2: DELETE rejects invalid expectedVersion query params (400) & accepts valid positive int", async () => {
      const addedRst = await api("/api/constraints/restrictions", {
        method: "POST",
        token: u1.token,
        body: {
          type: "exclude_dish_keyword",
          value: "mushroom",
          priority: "soft",
        },
      });
      assert.equal(addedRst.status, 201);
      const currentVer = addedRst.body.ledgerVersion as number;
      const restrictions = (addedRst.body.ledger as { explicitRestrictions: Array<{ id: string; value: string }> }).explicitRestrictions;
      const rstId = restrictions.find((r) => r.value === "mushroom")!.id;

      for (const badVal of ["abc", "", "0", "-2", "1.5"]) {
        const res = await api(
          `/api/constraints/restrictions/${rstId}?expectedVersion=${encodeURIComponent(badVal)}`,
          { method: "DELETE", token: u1.token },
        );
        assert.equal(res.status, 400, `Expected 400 for expectedVersion='${badVal}', got ${res.status}`);
        assert.equal(res.body.error, "VALIDATION_ERROR");
      }

      const validDel = await api(
        `/api/constraints/restrictions/${rstId}?expectedVersion=${currentVer}`,
        { method: "DELETE", token: u1.token },
      );
      assert.equal(validDel.status, 200);
      assert.equal(validDel.body.ledgerVersion, currentVer + 1);
      return `rejected abc/' '/0/-2/1.5 (400), accepted v${currentVer}`;
    });

    // Targeted test for Issue 1: failed/concurrent optimistic-lock update MUST NOT invalidate active preview/passport
    await check("Issue 1: Losing optimistic-lock UPDATE does not invalidate active preview/passport", async () => {
      const prev = await api("/api/orders/preview", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(prev.status, 201);
      const p = prev.body.preview as { id: string; passportId: string };
      const curRes = await api("/api/constraints", { token: u1.token });
      const currentVer = curRes.body.ledgerVersion as number;

      // 1a. Stale version update must fail with 409 AND leave preview pending / passport active
      const stalePatch = await api("/api/constraints", {
        method: "PATCH",
        token: u1.token,
        body: { expectedVersion: currentVer - 1, maxDeliveryMinutes: 40 },
      });
      assert.equal(stalePatch.status, 409);
      assert.equal(stalePatch.body.error, "LEDGER_VERSION_CONFLICT");

      const [prevAfterStale] = await db
        .select({ status: orderPreviews.status })
        .from(orderPreviews)
        .where(eq(orderPreviews.id, p.id))
        .limit(1);
      const [passAfterStale] = await db
        .select({ validityStatus: assurancePassports.validityStatus })
        .from(assurancePassports)
        .where(eq(assurancePassports.id, p.passportId))
        .limit(1);
      assert.equal(prevAfterStale.status, "pending");
      assert.equal(passAfterStale.validityStatus, "active");

      // 1b. Direct writable CTE test with stale version confirms 0 rows updated & 0 invalidations
      const cteZero = await db.execute(sql`
        WITH updated AS (
          UPDATE user_constraint_ledgers
          SET version = version + 1, updated_at = NOW()
          WHERE user_id = ${u1.userId}::uuid
            AND version = ${currentVer - 1}
          RETURNING user_id
        ),
        inv_previews AS (
          UPDATE order_previews
          SET status = 'invalidated'
          WHERE user_id IN (SELECT user_id FROM updated)
            AND status IN ('pending', 'confirmed')
        ),
        inv_passports AS (
          UPDATE assurance_passports
          SET validity_status = 'invalidated'
          WHERE user_id IN (SELECT user_id FROM updated)
            AND validity_status = 'active'
        )
        SELECT * FROM updated
      `);
      assert.equal(cteZero.rows.length, 0);

      const [prevAfterCte] = await db
        .select({ status: orderPreviews.status })
        .from(orderPreviews)
        .where(eq(orderPreviews.id, p.id))
        .limit(1);
      const [passAfterCte] = await db
        .select({ validityStatus: assurancePassports.validityStatus })
        .from(assurancePassports)
        .where(eq(assurancePassports.id, p.passportId))
        .limit(1);
      assert.equal(prevAfterCte.status, "pending");
      assert.equal(passAfterCte.validityStatus, "active");

      // 1c. Real concurrent race with same expectedVersion -> exactly [200, 409]
      const [r1, r2] = await Promise.all([
        api("/api/constraints", {
          method: "PATCH",
          token: u1.token,
          body: { expectedVersion: currentVer, maxDeliveryMinutes: 55 },
        }),
        api("/api/constraints", {
          method: "PATCH",
          token: u1.token,
          body: { expectedVersion: currentVer, maxDeliveryMinutes: 50 },
        }),
      ]);
      const raceStatuses = [r1.status, r2.status].sort();
      assert.deepEqual(raceStatuses, [200, 409]);
      const loser = r1.status === 409 ? r1 : r2;
      assert.equal(loser.body.error, "LEDGER_VERSION_CONFLICT");

      // Winning update incremented version by exactly 1 and invalidated the preview/passport
      const afterRace = await api("/api/constraints", { token: u1.token });
      assert.equal(afterRace.body.ledgerVersion, currentVer + 1);
      const [prevAfterWin] = await db
        .select({ status: orderPreviews.status })
        .from(orderPreviews)
        .where(eq(orderPreviews.id, p.id))
        .limit(1);
      assert.equal(prevAfterWin.status, "invalidated");

      return `stale preserved pending/active; race=[200,409], v${currentVer}->v${currentVer + 1}`;
    });

    // 10. Cross-user isolation
    await check("10. Cross-user constraint ledger isolation enforced", async () => {
      const u2Ledger = await api("/api/constraints", { token: u2.token });
      assert.equal(u2Ledger.status, 200);
      assert.equal(u2Ledger.body.ledgerVersion, 1);
      assert.deepEqual((u2Ledger.body.ledger as { preferredCuisines: string[] }).preferredCuisines, []);

      const fakeDel = await api("/api/constraints/restrictions/rst_doesnotexist", {
        method: "DELETE",
        token: u2.token,
      });
      assert.equal(fakeDel.status, 404);
      return "u2 independent v1 & cross-restriction=404";
    });

    // 13. Confirm-time ledgerVersion mismatch rejected with CONSTRAINTS_CHANGED
    await check("13. Confirm-time ledgerVersion mismatch rejected (409 CONSTRAINTS_CHANGED)", async () => {
      const prev = await api("/api/orders/preview", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(prev.status, 201);
      const p = prev.body.preview as {
        id: string;
        confirmationId: string;
        snapshot: Record<string, unknown>;
      };
      // Simulate stale snapshot ledgerVersion on this test preview row only.
      const staleSnapshot = structuredClone(p.snapshot) as {
        constraints: { ledgerVersion: number };
      };
      staleSnapshot.constraints.ledgerVersion = 1;
      await db
        .update(orderPreviews)
        .set({ cartSnapshot: staleSnapshot as unknown as Record<string, unknown> })
        .where(eq(orderPreviews.id, p.id));

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: u1.token,
        body: { confirmationId: p.confirmationId },
      });
      assert.equal(conf.status, 409);
      assert.equal(conf.body.error, "CONSTRAINTS_CHANGED");
      return "409 CONSTRAINTS_CHANGED";
    });

    // Happy-path order confirmation with matching ledgerVersion
    await check("Happy-path confirmation succeeds with matching persistent ledgerVersion", async () => {
      const prev = await api("/api/orders/preview", {
        method: "POST",
        token: u1.token,
        body: {},
      });
      assert.equal(prev.status, 201);
      const confirmId = (prev.body.preview as { confirmationId: string }).confirmationId;

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: u1.token,
        body: { confirmationId: confirmId },
      });
      assert.equal(conf.status, 201);
      assert.equal((conf.body.order as { status: string }).status, "PLACED");
      return `order PLACED`;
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
    const leftoverLedgers = createdUserIds.length > 0
      ? await db
          .select({ id: userConstraintLedgers.id })
          .from(userConstraintLedgers)
          .where(inArray(userConstraintLedgers.userId, createdUserIds))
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
      `CLEANUP: deletedUsers=${createdUserIds.length}, leftoverUsers=${leftoverUsers.length}, leftoverLedgers=${leftoverLedgers.length}, leftoverPassports=${leftoverPassports.length}, restaurants=${(rCount.rows[0] as { c: number }).c}, dishes=${(dCount.rows[0] as { c: number }).c}`,
    );
    const failed = results.filter((r) => r.startsWith("FAIL:")).length;
    console.log(`SUMMARY: ${results.length - failed}/${results.length} passed`);
    process.exitCode =
      failed > 0 ||
      leftoverUsers.length > 0 ||
      leftoverLedgers.length > 0 ||
      leftoverPassports.length > 0
        ? 1
        : 0;
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
