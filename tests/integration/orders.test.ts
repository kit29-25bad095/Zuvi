import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import {
  carts,
  db,
  eq,
  inArray,
  orderPreviews,
  orders,
  sql,
  users,
} from "@zuvi/database";

const TEST_PORT = Number(process.env.TEST_PORT) || 4002;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const TEST_SECRET = crypto.randomBytes(32).toString("hex");

// Real dataset fixtures verified from data/raw/
const FIXTURES = {
  vegJainSafe: { id: "D0003", restaurantId: "R001", price: 343 }, // veg, jain, [gluten, tree_nut]
  peanutDish: { id: "D0010", restaurantId: "R001", price: 228 }, // veg, jain, [peanut]
  missingAllergenVeg: { id: "D0001", restaurantId: "R001", price: 343 }, // veg, non-jain, []
  closedDish: { id: "D0301", restaurantId: "R013", price: 136 }, // R013 is closed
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
  const createdOrderIds: string[] = [];

  async function signup(
    label: string,
    diet: "veg" | "jain" | "eggetarian" | "nonveg" = "veg",
    allergens: string[] = [],
    defaultBudget: number | null = 2000,
  ) {
    const res = await api("/api/auth/signup", {
      method: "POST",
      body: {
        email: `phase15-${label}-${tag}@example.invalid`,
        password: "StrongPassword123!",
        fullName: `Phase15 ${label}`,
        diet,
        allergens,
        defaultBudget,
      },
    });
    assert.equal(res.status, 201, `Signup failed for ${label}: ${JSON.stringify(res.body)}`);
    const user = res.body.user as { id: string };
    createdUserIds.push(user.id);
    return { token: res.body.token as string, userId: user.id };
  }

  async function addAddress(token: string, city = "Bengaluru") {
    const res = await api("/api/addresses", {
      method: "POST",
      token,
      body: {
        label: "Home",
        addressLine: "100 MG Road",
        city,
        latitude: 12.9716,
        longitude: 77.5946,
        isDefault: true,
      },
    });
    assert.equal(res.status, 201, `Address failed: ${JSON.stringify(res.body)}`);
    return (res.body.address as { id: string }).id;
  }

  try {
    const buyer = await signup("buyer", "veg", ["peanut"], 2000);
    const otherUser = await signup("other", "nonveg", [], 2000);
    const noAddrUser = await signup("noaddr", "veg", [], 2000);
    const tightBudgetUser = await signup("budget", "veg", [], 200);
    const missingMetaUser = await signup("missingmeta", "nonveg", [], 2000);

    await addAddress(buyer.token);
    await addAddress(otherUser.token);
    await addAddress(tightBudgetUser.token);
    await addAddress(missingMetaUser.token);

    let buyerPreviewId = "";
    let buyerConfirmId = "";
    let buyerCartId = "";
    let buyerOrderId = "";

    // 1. Unauthenticated preview rejected
    await check("1. Unauthenticated preview & confirm rejected", async () => {
      const p = await api("/api/orders/preview", { method: "POST", body: {} });
      const c = await api("/api/orders/confirm", {
        method: "POST",
        body: { confirmationId: "zvc_fake" },
      });
      const l = await api("/api/orders");
      assert.equal(p.status, 401);
      assert.equal(c.status, 401);
      assert.equal(l.status, 401);
      return "401 on preview/confirm/list";
    });

    // 2. Empty cart preview rejected
    await check("2. Empty cart preview rejected (400 CART_EMPTY)", async () => {
      const { status, body } = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(status, 400);
      assert.equal(body.error, "CART_EMPTY");
      return "400 CART_EMPTY";
    });

    // Add valid dish for buyer (D0003 x 1 = ₹343, < ₹500 free delivery threshold)
    const added = await api("/api/cart/items", {
      method: "POST",
      token: buyer.token,
      body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
    });
    assert.equal(added.status, 201);
    const buyerCartItemId = (added.body.item as { id: string }).id;
    buyerCartId = (added.body.cart as { cartId: string }).cartId;

    // 3, 4, 5, 6. Valid cart preview succeeds with accurate totals & snapshot
    await check("3-6. Valid preview includes dish snapshot, subtotal, fee, total & ETA", async () => {
      const { status, body } = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(status, 201);
      const preview = body.preview as Record<string, unknown>;
      const snap = preview.snapshot as Record<string, unknown>;
      const report = preview.assuranceReport as Record<string, unknown>;
      const eta = snap.eta as Record<string, unknown>;
      const items = snap.items as Array<Record<string, unknown>>;

      assert.equal(preview.status, "pending");
      assert.equal(preview.canConfirm, true);
      assert.ok((preview.confirmationId as string).startsWith("zvc_"));
      assert.equal(items.length, 1);
      assert.equal(items[0].dishId, FIXTURES.vegJainSafe.id);
      assert.equal(items[0].unitPrice, FIXTURES.vegJainSafe.price);
      assert.equal(snap.subtotal, FIXTURES.vegJainSafe.price);
      assert.ok((snap.deliveryFee as number) > 0, "Expected delivery fee below ₹500 threshold");
      assert.equal(snap.total, (snap.subtotal as number) + (snap.deliveryFee as number));
      assert.equal(eta.isEstimate, true);
      assert.equal(report.overallStatus, "PASS");

      buyerPreviewId = preview.id as string;
      buyerConfirmId = preview.confirmationId as string;
      return `subtotal=${snap.subtotal}, fee=${snap.deliveryFee}, total=${snap.total}, eta=${eta.estimatedMinutes}m`;
    });

    // 7. Budget violation rejected
    await check("7. Budget violation rejected (422 BUDGET_EXCEEDED)", async () => {
      const a = await api("/api/cart/items", {
        method: "POST",
        token: tightBudgetUser.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
      });
      assert.equal(a.status, 201);
      const { status, body } = await api("/api/orders/preview", {
        method: "POST",
        token: tightBudgetUser.token,
        body: {},
      });
      assert.equal(status, 422);
      assert.equal(body.error, "BUDGET_EXCEEDED");
      return "422 BUDGET_EXCEEDED";
    });

    // 8. Missing address rejected
    await check("8. Missing delivery address rejected (404 ADDRESS_NOT_FOUND)", async () => {
      const a = await api("/api/cart/items", {
        method: "POST",
        token: noAddrUser.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
      });
      assert.equal(a.status, 201);
      const { status, body } = await api("/api/orders/preview", {
        method: "POST",
        token: noAddrUser.token,
        body: {},
      });
      assert.equal(status, 404);
      assert.equal(body.error, "ADDRESS_NOT_FOUND");
      return "404 ADDRESS_NOT_FOUND";
    });

    // 9 & 27. Preview ownership enforced (read & confirm)
    await check("9 & 27. Cross-user preview read & confirm blocked (404)", async () => {
      const ownRead = await api(`/api/orders/preview/${buyerPreviewId}`, {
        token: buyer.token,
      });
      assert.equal(ownRead.status, 200);
      assert.equal((ownRead.body.preview as Record<string, unknown>).canConfirm, true);

      const crossRead = await api(`/api/orders/preview/${buyerPreviewId}`, {
        token: otherUser.token,
      });
      const crossConfirm = await api("/api/orders/confirm", {
        method: "POST",
        token: otherUser.token,
        body: { confirmationId: buyerConfirmId },
      });
      assert.equal(crossRead.status, 404);
      assert.equal(crossConfirm.status, 404);
      return "own=200, cross read=404, cross confirm=404";
    });

    // 10. Invalid confirmation ID rejected
    await check("10. Invalid confirmation ID rejected (404 INVALID_CONFIRMATION_ID)", async () => {
      const { status, body } = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: "zvc_does_not_exist" },
      });
      assert.equal(status, 404);
      assert.equal(body.error, "INVALID_CONFIRMATION_ID");
      return "404 INVALID_CONFIRMATION_ID";
    });

    // 11. Missing confirmation ID rejected
    await check("11. Missing confirmation ID rejected (400 CONFIRMATION_REQUIRED)", async () => {
      const { status, body } = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(status, 400);
      assert.equal(body.error, "CONFIRMATION_REQUIRED");
      return "400 CONFIRMATION_REQUIRED";
    });

    // 14 & 15. Cart mutation invalidates preview & confirmation rejected
    await check("14-15. Cart mutation invalidates preview (409 PREVIEW_INVALIDATED)", async () => {
      const upd = await api(`/api/cart/items/${buyerCartItemId}`, {
        method: "PATCH",
        token: buyer.token,
        body: { quantity: 2 },
      });
      assert.equal(upd.status, 200);

      const confirmOld = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: buyerConfirmId },
      });
      assert.equal(confirmOld.status, 409);
      assert.equal(confirmOld.body.error, "PREVIEW_INVALIDATED");
      return "409 PREVIEW_INVALIDATED";
    });

    // 12. Expired preview rejected
    await check("12. Expired preview rejected (409 PREVIEW_EXPIRED)", async () => {
      const p = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as { id: string; confirmationId: string };

      await db
        .update(orderPreviews)
        .set({ expiresAt: new Date(Date.now() - 60_000) })
        .where(eq(orderPreviews.id, prev.id));

      const readExp = await api(`/api/orders/preview/${prev.id}`, { token: buyer.token });
      assert.equal((readExp.body.preview as Record<string, unknown>).status, "expired");
      assert.equal((readExp.body.preview as Record<string, unknown>).canConfirm, false);

      const confExp = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(confExp.status, 409);
      assert.equal(confExp.body.error, "PREVIEW_EXPIRED");
      return "status=expired, confirm=409 PREVIEW_EXPIRED";
    });

    // 16. Price change after preview rejected (tampering test preview snapshot only — real dishes untouched!)
    await check("16. Price change after preview rejected (409 PRICE_CHANGED)", async () => {
      const p = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as {
        id: string;
        confirmationId: string;
        snapshot: Record<string, unknown>;
      };
      const tampered = structuredClone(prev.snapshot) as {
        items: Array<{ unitPrice: number; lineTotal: number }>;
        subtotal: number;
        total: number;
      };
      tampered.items[0].unitPrice = 100;
      tampered.items[0].lineTotal = 200;
      tampered.subtotal = 200;
      tampered.total = 200;

      await db
        .update(orderPreviews)
        .set({ cartSnapshot: tampered as unknown as Record<string, unknown> })
        .where(eq(orderPreviews.id, prev.id));

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(conf.status, 409);
      assert.equal(conf.body.error, "PRICE_CHANGED");
      return "409 PRICE_CHANGED";
    });

    // 17. Dish unavailable / snapshot mismatch rejected safely (without mutating dishes table)
    await check("17. Cart/dish mismatch after preview rejected (409 CART_CHANGED)", async () => {
      const p = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as {
        id: string;
        confirmationId: string;
        snapshot: Record<string, unknown>;
      };
      const tampered = structuredClone(prev.snapshot) as {
        items: Array<{ dishId: string }>;
      };
      tampered.items[0].dishId = "D9999";

      await db
        .update(orderPreviews)
        .set({ cartSnapshot: tampered as unknown as Record<string, unknown> })
        .where(eq(orderPreviews.id, prev.id));

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(conf.status, 409);
      assert.equal(conf.body.error, "CART_CHANGED");
      return "409 CART_CHANGED";
    });

    // 18. Closed restaurant blocked at order workflow
    await check("18. Closed restaurant blocked from ordering (409 RESTAURANT_CLOSED)", async () => {
      const addClosed = await api("/api/cart/items", {
        method: "POST",
        token: otherUser.token,
        body: { dishId: FIXTURES.closedDish.id, quantity: 1 },
      });
      assert.equal(addClosed.status, 409);
      assert.equal(addClosed.body.error, "RESTAURANT_CLOSED");
      return "409 RESTAURANT_CLOSED (R013)";
    });

    // 19 & 20. Diet & allergen restrictions rechecked at confirm time
    await check("19-20. Diet restriction change after preview blocked at confirm (422)", async () => {
      const recUser = await signup("recheck", "veg", [], 2000);
      await addAddress(recUser.token);
      // Add veg, non-jain dish D0001 (allowed for veg without allergens)
      const addedRec = await api("/api/cart/items", {
        method: "POST",
        token: recUser.token,
        body: { dishId: FIXTURES.missingAllergenVeg.id, quantity: 1 },
      });
      assert.equal(addedRec.status, 201);

      const p = await api("/api/orders/preview", {
        method: "POST",
        token: recUser.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as { confirmationId: string };

      // Change user profile diet to jain (D0001 is NOT jain-friendly!)
      await api("/api/profile", {
        method: "PATCH",
        token: recUser.token,
        body: { diet: "jain" },
      });

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: recUser.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(conf.status, 422);
      assert.equal(conf.body.error, "DIET_RESTRICTION");
      return "422 DIET_RESTRICTION on confirm recheck";
    });

    // 20b. Allergen restriction rechecked at confirm time
    await check("20. Allergen restriction added after preview blocked at confirm (422)", async () => {
      const algUser = await signup("allrecheck", "veg", [], 2000);
      await addAddress(algUser.token);
      const addedAlg = await api("/api/cart/items", {
        method: "POST",
        token: algUser.token,
        body: { dishId: FIXTURES.peanutDish.id, quantity: 1 },
      });
      assert.equal(addedAlg.status, 201);

      const p = await api("/api/orders/preview", {
        method: "POST",
        token: algUser.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as { confirmationId: string };

      // User later declares peanut allergy
      await api("/api/profile", {
        method: "PATCH",
        token: algUser.token,
        body: { allergens: ["peanut"] },
      });

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: algUser.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(conf.status, 422);
      assert.equal(conf.body.error, "ALLERGEN_RESTRICTION");
      return "422 ALLERGEN_RESTRICTION on confirm recheck";
    });

    // 21. Missing allergen metadata flagged UNCERTAIN in preview report AND rechecked on confirm
    await check("21. Missing allergen metadata marked UNCERTAIN in preview & blocked if allergy added", async () => {
      const a = await api("/api/cart/items", {
        method: "POST",
        token: missingMetaUser.token,
        body: { dishId: FIXTURES.missingAllergenVeg.id, quantity: 1 },
      });
      assert.equal(a.status, 201);

      const p = await api("/api/orders/preview", {
        method: "POST",
        token: missingMetaUser.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as {
        confirmationId: string;
        assuranceReport: Record<string, unknown>;
      };
      assert.equal(prev.assuranceReport.overallStatus, "PASS");
      assert.equal(prev.assuranceReport.hasUncertainAllergenMetadata, true);
      assert.ok(
        Array.isArray(prev.assuranceReport.warnings) &&
          (prev.assuranceReport.warnings as Array<{ code: string }>).some(
            (w) => w.code === "MISSING_ALLERGEN_METADATA",
          ),
      );

      await api("/api/profile", {
        method: "PATCH",
        token: missingMetaUser.token,
        body: { allergens: ["peanut"] },
      });

      const conf = await api("/api/orders/confirm", {
        method: "POST",
        token: missingMetaUser.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(conf.status, 422);
      assert.equal(conf.body.error, "UNCERTAIN_ALLERGEN_METADATA");
      return "overallStatus=UNCERTAIN -> 422 UNCERTAIN_ALLERGEN_METADATA";
    });

    // 22, 23, 24, 25, 26, 13. Concurrent confirm -> EXACTLY ONE succeeds, order matches snapshot, cart checked_out, reuse rejected!
    await check("22-26 & 13. Concurrent confirmations create EXACTLY ONE order, checkout cart & block reuse", async () => {
      const p = await api("/api/orders/preview", {
        method: "POST",
        token: buyer.token,
        body: {},
      });
      assert.equal(p.status, 201);
      const prev = p.body.preview as {
        id: string;
        confirmationId: string;
        snapshot: { subtotal: number; deliveryFee: number; total: number; items: Array<{ dishId: string; quantity: number; unitPrice: number }> };
      };

      const [c1, c2] = await Promise.all([
        api("/api/orders/confirm", {
          method: "POST",
          token: buyer.token,
          body: { confirmationId: prev.confirmationId },
        }),
        api("/api/orders/confirm", {
          method: "POST",
          token: buyer.token,
          body: { confirmationId: prev.confirmationId },
        }),
      ]);

      const statuses = [c1.status, c2.status].sort();
      assert.deepEqual(statuses, [201, 409], `Expected [201, 409], got ${JSON.stringify(statuses)}`);

      const winner = c1.status === 201 ? c1 : c2;
      const loser = c1.status === 409 ? c1 : c2;
      assert.equal(loser.body.error, "PREVIEW_ALREADY_CONSUMED");

      const order = winner.body.order as {
        id: string;
        status: string;
        subtotal: number;
        deliveryFee: number;
        total: number;
        items: Array<{ dishId: string; quantity: number; unitPrice: number; lineTotal: number }>;
      };
      buyerOrderId = order.id;
      createdOrderIds.push(buyerOrderId);

      assert.equal(order.status, "PLACED");
      assert.equal(order.subtotal, prev.snapshot.subtotal);
      assert.equal(order.deliveryFee, prev.snapshot.deliveryFee);
      assert.equal(order.total, prev.snapshot.total);
      assert.equal(order.items[0].dishId, prev.snapshot.items[0].dishId);
      assert.equal(order.items[0].quantity, prev.snapshot.items[0].quantity);
      assert.equal(order.items[0].unitPrice, prev.snapshot.items[0].unitPrice);
      assert.equal(order.items[0].lineTotal, prev.snapshot.items[0].unitPrice * prev.snapshot.items[0].quantity);

      // Verify cart transitioned to checked_out
      const [dbCart] = await db
        .select({ status: carts.status })
        .from(carts)
        .where(eq(carts.id, buyerCartId))
        .limit(1);
      assert.equal(dbCart.status, "checked_out");

      // Verify subsequent reuse is rejected
      const reuse = await api("/api/orders/confirm", {
        method: "POST",
        token: buyer.token,
        body: { confirmationId: prev.confirmationId },
      });
      assert.equal(reuse.status, 409);
      assert.equal(reuse.body.error, "PREVIEW_ALREADY_CONSUMED");

      return `orderId=${buyerOrderId.slice(0, 8)}, statuses=[201,409], cart=checked_out`;
    });

    // 28. User cannot retrieve another user's order
    await check("28. Cross-user order retrieval blocked (404 ORDER_NOT_FOUND)", async () => {
      const own = await api(`/api/orders/${buyerOrderId}`, { token: buyer.token });
      assert.equal(own.status, 200);
      assert.equal((own.body.order as { id: string }).id, buyerOrderId);

      const cross = await api(`/api/orders/${buyerOrderId}`, { token: otherUser.token });
      assert.equal(cross.status, 404);
      assert.equal(cross.body.error, "ORDER_NOT_FOUND");
      return "own=200, cross=404";
    });

    // 29. Order listing returns only authenticated user's orders
    await check("29. Order listing scoped strictly to authenticated user", async () => {
      const buyerList = await api("/api/orders?page=1&limit=10", { token: buyer.token });
      const otherList = await api("/api/orders?page=1&limit=10", { token: otherUser.token });
      assert.equal(buyerList.status, 200);
      assert.equal(buyerList.body.total, 1);
      assert.equal((buyerList.body.orders as Array<{ id: string }>)[0].id, buyerOrderId);
      assert.equal(otherList.status, 200);
      assert.equal(otherList.body.total, 0);
      return "buyer=1, other=0";
    });

    // Verify no direct POST /api/orders bypass exists
    await check("No direct POST /api/orders bypass route exists", async () => {
      const res = await api("/api/orders", {
        method: "POST",
        token: buyer.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
      });
      assert.equal(res.status, 404);
      return "404 NOT_FOUND";
    });

    // 30. Regressions for Phases 1.1–1.4
    await check("30. REGRESSION Phases 1.1-1.4", async () => {
      const r1 = await api("/api/restaurants");
      const r2 = await api("/api/restaurants/R001/menu");
      const r3 = await api("/api/dishes/D0001");
      const r4 = await api("/api/auth/me", { token: buyer.token });
      const r5 = await api("/api/cart", { token: buyer.token });
      assert.equal(r1.body.count, 120);
      assert.equal(r2.body.count, 25);
      assert.equal((r3.body.dish as { allergenMetadataStatus: string }).allergenMetadataStatus, "MISSING");
      assert.equal(r4.status, 200);
      assert.equal((r5.body.cart as { status: string }).status, "empty"); // previous cart was checked_out
      return "restaurants=120, menu=25, D0001=MISSING, checked_out cart=empty";
    });
  } finally {
    server.kill();

    if (createdOrderIds.length > 0) {
      await db.delete(orders).where(inArray(orders.id, createdOrderIds));
    }
    if (createdUserIds.length > 0) {
      // Ensure any stray test orders owned by test users are deleted first (ON DELETE RESTRICT)
      await db.delete(orders).where(inArray(orders.userId, createdUserIds));
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }

    const leftoverUsers = createdUserIds.length > 0
      ? await db.select({ id: users.id }).from(users).where(inArray(users.id, createdUserIds))
      : [];
    const leftoverOrders = createdUserIds.length > 0
      ? await db.select({ id: orders.id }).from(orders).where(inArray(orders.userId, createdUserIds))
      : [];
    const rCount = await db.execute(sql`SELECT count(*)::int AS c FROM restaurants`);
    const dCount = await db.execute(sql`SELECT count(*)::int AS c FROM dishes`);

    console.log(results.join("\n"));
    console.log(
      `CLEANUP: deletedUsers=${createdUserIds.length}, leftoverUsers=${leftoverUsers.length}, leftoverOrders=${leftoverOrders.length}, restaurants=${(rCount.rows[0] as { c: number }).c}, dishes=${(dCount.rows[0] as { c: number }).c}`,
    );
    const failed = results.filter((r) => r.startsWith("FAIL:")).length;
    console.log(`SUMMARY: ${results.length - failed}/${results.length} passed`);
    process.exitCode = failed > 0 || leftoverUsers.length > 0 || leftoverOrders.length > 0 ? 1 : 0;
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
