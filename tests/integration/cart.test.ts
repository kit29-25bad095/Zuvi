import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import {
  carts,
  db,
  eq,
  inArray,
  orderPreviews,
  sql,
  users,
} from "@zuvi/database";

const TEST_PORT = Number(process.env.TEST_PORT) || 4001;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const TEST_SECRET = crypto.randomBytes(32).toString("hex");

// Real dataset fixtures verified from data/raw/
const FIXTURES = {
  vegJainSafe: { id: "D0003", restaurantId: "R001", price: 343 }, // veg, jain, [gluten, tree_nut]
  vegNonJainSafe: { id: "D0051", restaurantId: "R003", price: 231 }, // veg, non-jain, [gluten, soy]
  peanutDish: { id: "D0010", restaurantId: "R001", price: 228 }, // veg, jain, [peanut]
  missingAllergenVeg: { id: "D0001", restaurantId: "R001", price: 343 }, // veg, non-jain, []
  eggDish: { id: "D0056", restaurantId: "R003", price: 277 }, // egg, [egg, soy]
  nonvegDish: { id: "D0002", restaurantId: "R001", price: 286 }, // nonveg, []
  closedDish: { id: "D0301", restaurantId: "R013", price: 136 }, // closed restaurant R013
  otherOpenDish: { id: "D0033", restaurantId: "R002", price: 409 }, // open restaurant R002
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

  async function signup(
    label: string,
    diet: "veg" | "jain" | "eggetarian" | "nonveg",
    allergens: string[] = [],
  ) {
    const res = await api("/api/auth/signup", {
      method: "POST",
      body: {
        email: `phase14-${label}-${tag}@example.invalid`,
        password: "StrongPassword123!",
        fullName: `Phase14 ${label}`,
        diet,
        allergens,
        defaultBudget: 1000,
      },
    });
    assert.equal(res.status, 201, `Signup failed for ${label}: ${JSON.stringify(res.body)}`);
    const user = res.body.user as { id: string };
    createdUserIds.push(user.id);
    return { token: res.body.token as string, userId: user.id };
  }

  try {
    const vegPeanut = await signup("veg-peanut", "veg", ["peanut"]);
    const jainUser = await signup("jain", "jain", []);
    const eggUser = await signup("eggetarian", "eggetarian", []);
    const nonvegUser = await signup("nonveg", "nonveg", []);

    let vegItemId = "";
    let vegCartId = "";

    // 1. Unauthenticated access rejected
    await check("1. Unauthenticated cart access rejected", async () => {
      const r1 = await api("/api/cart");
      const r2 = await api("/api/cart/summary");
      const r3 = await api("/api/cart/items", {
        method: "POST",
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
      });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 401);
      return "401 on GET/summary/POST";
    });

    // 2. Empty cart retrieval
    await check("2. Authenticated user retrieves empty cart", async () => {
      const { status, body } = await api("/api/cart", { token: vegPeanut.token });
      assert.equal(status, 200);
      const cart = body.cart as Record<string, unknown>;
      assert.equal(cart.cartId, null);
      assert.equal(cart.status, "empty");
      assert.deepEqual(cart.items, []);
      assert.equal(cart.subtotal, 0);
      assert.equal(cart.itemCount, 0);

      const sum = await api("/api/cart/summary", { token: vegPeanut.token });
      assert.equal(sum.status, 200);
      assert.equal((sum.body.summary as Record<string, unknown>).subtotal, 0);
      return "empty cart + summary ok";
    });

    // 3 & 4. Add valid dish + auto-create cart
    await check("3-4. Add valid dish auto-creates active cart with DB price", async () => {
      const { status, body } = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 2 },
      });
      assert.equal(status, 201);
      const cart = body.cart as Record<string, unknown>;
      const item = body.item as Record<string, unknown>;
      assert.equal(typeof cart.cartId, "string");
      assert.equal(cart.status, "active");
      assert.equal(item.dishId, FIXTURES.vegJainSafe.id);
      assert.equal(item.unitPrice, FIXTURES.vegJainSafe.price);
      assert.equal(item.quantity, 2);
      assert.equal(item.lineTotal, FIXTURES.vegJainSafe.price * 2);
      assert.equal(cart.subtotal, FIXTURES.vegJainSafe.price * 2);
      assert.equal(cart.itemCount, 2);
      assert.equal(
        (cart.restaurant as Record<string, unknown>).id,
        FIXTURES.vegJainSafe.restaurantId,
      );
      vegItemId = item.id as string;
      vegCartId = cart.cartId as string;
      return `cartId=${vegCartId.slice(0, 8)}, subtotal=${cart.subtotal}`;
    });

    // Client-supplied price / userId rejected
    await check("Tampered price/userId fields rejected (400)", async () => {
      const r1 = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1, price: 1 },
      });
      const r2 = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1, userId: nonvegUser.userId },
      });
      assert.equal(r1.status, 400);
      assert.equal(r2.status, 400);
      return "strict Zod rejected price & userId";
    });

    // 5. Quantity update
    await check("5. Quantity update recalculates subtotal", async () => {
      const { status, body } = await api(`/api/cart/items/${vegItemId}`, {
        method: "PATCH",
        token: vegPeanut.token,
        body: { quantity: 3 },
      });
      assert.equal(status, 200);
      const cart = body.cart as Record<string, unknown>;
      assert.equal(cart.itemCount, 3);
      assert.equal(cart.subtotal, FIXTURES.vegJainSafe.price * 3);
      return `qty=3, subtotal=${cart.subtotal}`;
    });

    // 8 & 9. Re-adding same dish increments quantity
    await check("8-9. Re-adding same dish increases quantity (no duplicate row)", async () => {
      const { status, body } = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id.toLowerCase(), quantity: 2 },
      });
      assert.equal(status, 201);
      const cart = body.cart as Record<string, unknown>;
      assert.equal(cart.lineItemCount, 1);
      assert.equal(cart.itemCount, 5);
      assert.equal(cart.subtotal, FIXTURES.vegJainSafe.price * 5);
      return `lineItemCount=1, qty=5, subtotal=${cart.subtotal}`;
    });

    // Preview invalidation on cart mutation
    await check("Cart mutation invalidates pending order_previews", async () => {
      const confirmId = `phase14-prev-${tag}`;
      await db.insert(orderPreviews).values({
        userId: vegPeanut.userId,
        cartId: vegCartId,
        confirmationId: confirmId,
        cartSnapshot: { subtotal: FIXTURES.vegJainSafe.price * 5 },
        assuranceReport: { status: "PASS" },
        status: "pending",
        expiresAt: new Date(Date.now() + 5 * 60 * 1000),
      });

      await api(`/api/cart/items/${vegItemId}`, {
        method: "PATCH",
        token: vegPeanut.token,
        body: { quantity: 2 },
      });

      const [preview] = await db
        .select({ status: orderPreviews.status })
        .from(orderPreviews)
        .where(eq(orderPreviews.confirmationId, confirmId))
        .limit(1);
      assert.equal(preview.status, "invalidated");
      return "preview status -> invalidated";
    });

    // Concurrency test: parallel adds of same dish
    await check("Concurrency: parallel adds combine atomically", async () => {
      const [r1, r2] = await Promise.all([
        api("/api/cart/items", {
          method: "POST",
          token: vegPeanut.token,
          body: { dishId: FIXTURES.vegJainSafe.id, quantity: 1 },
        }),
        api("/api/cart/items", {
          method: "POST",
          token: vegPeanut.token,
          body: { dishId: FIXTURES.vegJainSafe.id, quantity: 2 },
        }),
      ]);
      assert.equal(r1.status, 201);
      assert.equal(r2.status, 201);

      const finalCart = await api("/api/cart", { token: vegPeanut.token });
      const cart = finalCart.body.cart as Record<string, unknown>;
      assert.equal(cart.lineItemCount, 1);
      assert.equal(cart.itemCount, 5); // 2 + 1 + 2
      assert.equal(cart.subtotal, FIXTURES.vegJainSafe.price * 5);
      return "2 + 1 + 2 = 5 (single row)";
    });

    // 10. Different restaurant rejected
    await check("10. Different restaurant dish rejected (409 RESTAURANT_MISMATCH)", async () => {
      const { status, body } = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.otherOpenDish.id, quantity: 1 },
      });
      assert.equal(status, 409);
      assert.equal(body.error, "RESTAURANT_MISMATCH");
      return "409 RESTAURANT_MISMATCH";
    });

    // 11. Nonexistent dish rejected
    await check("11. Nonexistent dish rejected (404 DISH_NOT_FOUND)", async () => {
      const { status, body } = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: "D9999", quantity: 1 },
      });
      assert.equal(status, 404);
      assert.equal(body.error, "DISH_NOT_FOUND");
      return "404 DISH_NOT_FOUND";
    });

    // 12, 13, 14. Quantity validation
    await check("12-14. Zero, negative, and decimal quantities rejected", async () => {
      const zero = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: 0 },
      });
      const neg = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.vegJainSafe.id, quantity: -3 },
      });
      const dec = await api(`/api/cart/items/${vegItemId}`, {
        method: "PATCH",
        token: vegPeanut.token,
        body: { quantity: 1.5 },
      });
      assert.equal(zero.status, 400);
      assert.equal(zero.body.error, "INVALID_QUANTITY");
      assert.equal(neg.status, 400);
      assert.equal(neg.body.error, "INVALID_QUANTITY");
      assert.equal(dec.status, 400);
      assert.equal(dec.body.error, "INVALID_QUANTITY");
      return "400 INVALID_QUANTITY for 0, -3, 1.5";
    });

    // 15. Veg user cannot add egg or nonveg
    await check("15. Veg user blocked from egg & nonveg dishes", async () => {
      const egg = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.eggDish.id, quantity: 1 },
      });
      const nonveg = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.nonvegDish.id, quantity: 1 },
      });
      assert.equal(egg.status, 422);
      assert.equal(egg.body.error, "DIET_RESTRICTION");
      assert.equal(nonveg.status, 422);
      assert.equal(nonveg.body.error, "DIET_RESTRICTION");
      return "422 DIET_RESTRICTION";
    });

    // 16. Jain user cannot add non-Jain veg dish
    await check("16. Jain user blocked from non-Jain-friendly dish", async () => {
      const res = await api("/api/cart/items", {
        method: "POST",
        token: jainUser.token,
        body: { dishId: FIXTURES.vegNonJainSafe.id, quantity: 1 },
      });
      assert.equal(res.status, 422);
      assert.equal(res.body.error, "DIET_RESTRICTION");
      return "422 DIET_RESTRICTION";
    });

    // 17. Eggetarian user cannot add nonveg (can add egg!)
    await check("17. Eggetarian user blocked from nonveg, allowed egg", async () => {
      const nonveg = await api("/api/cart/items", {
        method: "POST",
        token: eggUser.token,
        body: { dishId: FIXTURES.nonvegDish.id, quantity: 1 },
      });
      assert.equal(nonveg.status, 422);
      assert.equal(nonveg.body.error, "DIET_RESTRICTION");

      const egg = await api("/api/cart/items", {
        method: "POST",
        token: eggUser.token,
        body: { dishId: FIXTURES.eggDish.id, quantity: 1 },
      });
      assert.equal(egg.status, 201);
      return "nonveg=422, egg=201";
    });

    // 18. Allergen-containing dish rejected
    await check("18. Peanut-allergic user blocked from peanut dish", async () => {
      const res = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.peanutDish.id, quantity: 1 },
      });
      assert.equal(res.status, 422);
      assert.equal(res.body.error, "ALLERGEN_RESTRICTION");
      return "422 ALLERGEN_RESTRICTION";
    });

    // 19. Missing allergen metadata rejected for restricted user
    await check("19. Missing allergen metadata blocked as UNCERTAIN for restricted user", async () => {
      const res = await api("/api/cart/items", {
        method: "POST",
        token: vegPeanut.token,
        body: { dishId: FIXTURES.missingAllergenVeg.id, quantity: 1 },
      });
      assert.equal(res.status, 422);
      assert.equal(res.body.error, "UNCERTAIN_ALLERGEN_METADATA");
      return "422 UNCERTAIN_ALLERGEN_METADATA";
    });

    // 20, 21, 22. User isolation
    await check("20-22. User isolation blocks cross-user cart read/update/delete", async () => {
      const otherCart = await api("/api/cart", { token: nonvegUser.token });
      assert.equal(otherCart.status, 200);
      assert.equal((otherCart.body.cart as Record<string, unknown>).itemCount, 0);

      const crossPatch = await api(`/api/cart/items/${vegItemId}`, {
        method: "PATCH",
        token: nonvegUser.token,
        body: { quantity: 1 },
      });
      const crossDelete = await api(`/api/cart/items/${vegItemId}`, {
        method: "DELETE",
        token: nonvegUser.token,
      });
      assert.equal(crossPatch.status, 404);
      assert.equal(crossPatch.body.error, "CART_ITEM_NOT_FOUND");
      assert.equal(crossDelete.status, 404);
      assert.equal(crossDelete.body.error, "CART_ITEM_NOT_FOUND");
      return "cross-user read=empty, patch/delete=404";
    });

    // 23. Closed restaurant blocked
    await check("23. Closed restaurant dish rejected (409 RESTAURANT_CLOSED)", async () => {
      const res = await api("/api/cart/items", {
        method: "POST",
        token: nonvegUser.token,
        body: { dishId: FIXTURES.closedDish.id, quantity: 1 },
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, "RESTAURANT_CLOSED");
      return "409 RESTAURANT_CLOSED";
    });

    // 6. Item removal
    await check("6. Remove cart item works", async () => {
      const { status, body } = await api(`/api/cart/items/${vegItemId}`, {
        method: "DELETE",
        token: vegPeanut.token,
      });
      assert.equal(status, 200);
      assert.equal(body.deletedItemId, vegItemId);
      assert.equal((body.cart as Record<string, unknown>).itemCount, 0);
      assert.equal((body.cart as Record<string, unknown>).status, "empty");
      return "item removed, cart empty";
    });

    // 7. Cart clearing works
    await check("7. Clear active cart removes all items", async () => {
      const cleared = await api("/api/cart", {
        method: "DELETE",
        token: eggUser.token,
      });
      assert.equal(cleared.status, 200);
      assert.equal(cleared.body.clearedItemsCount, 1);
      assert.equal((cleared.body.cart as Record<string, unknown>).status, "empty");
      return "clearedItemsCount=1";
    });

    // Nonveg user can add missing-allergen dish with warning note surfaced
    await check("Unrestricted user gets allergenSafetyNote on MISSING metadata", async () => {
      const res = await api("/api/cart/items", {
        method: "POST",
        token: nonvegUser.token,
        body: { dishId: FIXTURES.missingAllergenVeg.id, quantity: 1 },
      });
      assert.equal(res.status, 201);
      const cart = res.body.cart as Record<string, unknown>;
      assert.equal(cart.hasUncertainAllergenMetadata, true);
      assert.equal(typeof cart.allergenSafetyNote, "string");
      return "hasUncertainAllergenMetadata=true";
    });

    // 24. Restaurant API regression
    await check("24. REGRESSION Phase 1.1 Restaurant API", async () => {
      const all = await api("/api/restaurants");
      const filtered = await api("/api/restaurants?city=Chennai&minRating=4&isOpen=true");
      assert.equal(all.status, 200);
      assert.equal(all.body.count, 120);
      assert.equal(filtered.status, 200);
      assert.ok((filtered.body.count as number) > 0);
      return `total=120, filtered=${filtered.body.count}`;
    });

    // 25. Menu & Dish API regression
    await check("25. REGRESSION Phase 1.2 Menu & Dish APIs", async () => {
      const menu = await api("/api/restaurants/R001/menu");
      const dish = await api("/api/dishes/D0001");
      assert.equal(menu.status, 200);
      assert.equal(menu.body.count, 25);
      assert.equal(dish.status, 200);
      assert.equal((dish.body.dish as Record<string, unknown>).allergenMetadataStatus, "MISSING");
      return "menu=25, D0001=MISSING";
    });

    // 26. Auth & Eval API regression
    await check("26. REGRESSION Phase 1.3 Auth, Profile & Eval Token APIs", async () => {
      const me = await api("/api/auth/me", { token: vegPeanut.token });
      const ev = await api("/api/eval/token", {
        method: "POST",
        body: { diet: "veg", allergens: ["peanut"], city: "Chennai", budget: 500 },
      });
      assert.equal(me.status, 200);
      assert.equal(ev.status, 200);
      assert.deepEqual(Object.keys(ev.body), ["token"]);
      const evProfile = await api("/api/profile", { token: ev.body.token as string });
      createdUserIds.push(((evProfile.body.user as { id: string }).id));
      return "auth/me + exact { token } ok";
    });
  } finally {
    server.kill();

    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }

    const leftoverUsers = createdUserIds.length > 0
      ? await db.select({ id: users.id }).from(users).where(inArray(users.id, createdUserIds))
      : [];
    const leftoverCarts = createdUserIds.length > 0
      ? await db.select({ id: carts.id }).from(carts).where(inArray(carts.userId, createdUserIds))
      : [];
    const rCount = await db.execute(sql`SELECT count(*)::int AS c FROM restaurants`);
    const dCount = await db.execute(sql`SELECT count(*)::int AS c FROM dishes`);

    console.log(results.join("\n"));
    console.log(
      `CLEANUP: deletedUsers=${createdUserIds.length}, leftoverUsers=${leftoverUsers.length}, leftoverCarts=${leftoverCarts.length}, restaurants=${(rCount.rows[0] as { c: number }).c}, dishes=${(dCount.rows[0] as { c: number }).c}`,
    );
    const failed = results.filter((r) => r.startsWith("FAIL:")).length;
    console.log(`SUMMARY: ${results.length - failed}/${results.length} passed`);
    process.exitCode = failed > 0 || leftoverUsers.length > 0 || leftoverCarts.length > 0 ? 1 : 0;
  }
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
