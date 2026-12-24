import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import {
  db,
  eq,
  inArray,
  orders,
  sql,
  users,
} from "@zuvi/database";

const TEST_PORT = Number(process.env.TEST_PORT) || 4003;
const BASE_URL = `http://localhost:${TEST_PORT}`;
const TEST_SECRET = crypto.randomBytes(32).toString("hex");
const SAFE_DISH_ID = "D0003"; // R001, veg, jain, [gluten, tree_nut], ₹343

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
        email: `phase16-${label}-${tag}@example.invalid`,
        password: "StrongPassword123!",
        fullName: `Phase16 ${label}`,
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

  async function placeOrder(token: string): Promise<string> {
    const added = await api("/api/cart/items", {
      method: "POST",
      token,
      body: { dishId: SAFE_DISH_ID, quantity: 1 },
    });
    assert.equal(added.status, 201);

    const preview = await api("/api/orders/preview", {
      method: "POST",
      token,
      body: {},
    });
    assert.equal(preview.status, 201);
    const confirmationId = (preview.body.preview as { confirmationId: string })
      .confirmationId;

    const confirmed = await api("/api/orders/confirm", {
      method: "POST",
      token,
      body: { confirmationId },
    });
    assert.equal(confirmed.status, 201);
    return (confirmed.body.order as { id: string }).id;
  }

  try {
    const owner = await signupWithAddress("owner");
    const other = await signupWithAddress("other");

    const orderLifecycle = await placeOrder(owner.token);

    // 1. Unauthenticated tracking rejected
    await check("1. Unauthenticated tracking, status, simulate & cancel rejected", async () => {
      const r1 = await api(`/api/orders/${orderLifecycle}/track`);
      const r2 = await api(`/api/orders/${orderLifecycle}/status`);
      const r3 = await api(`/api/orders/${orderLifecycle}/simulate-next`, { method: "POST" });
      const r4 = await api(`/api/orders/${orderLifecycle}/cancel`, { method: "POST" });
      assert.equal(r1.status, 401);
      assert.equal(r2.status, 401);
      assert.equal(r3.status, 401);
      assert.equal(r4.status, 401);
      return "401 on all 4 endpoints";
    });

    // 2, 4, 5. Owner can track newly placed order at PLACED
    await check("2, 4, 5. Owner tracks newly placed order at PLACED (simulated)", async () => {
      const tr = await api(`/api/orders/${orderLifecycle}/track`, { token: owner.token });
      assert.equal(tr.status, 200);
      assert.equal(tr.body.status, "PLACED");
      const tracking = tr.body.tracking as Record<string, unknown>;
      assert.equal(tracking.currentStage, "PLACED");
      assert.equal(tracking.isSimulated, true);
      assert.equal(tracking.canCancel, true);
      assert.ok((tracking.estimatedDeliveryMinutes as number) > 0);
      assert.equal(typeof tracking.cancellationPolicy, "string");
      assert.ok(Array.isArray(tr.body.items));

      const st = await api(`/api/orders/${orderLifecycle}/status`, { token: owner.token });
      assert.equal(st.status, 200);
      assert.equal(st.body.status, "PLACED");
      assert.equal(st.body.nextStage, "ACCEPTED");
      return `status=PLACED, eta=${tracking.estimatedDeliveryMinutes}m, isSimulated=true`;
    });

    // 3 & 18. Non-owner cannot track, view status, simulate, or cancel
    await check("3 & 18. Non-owner blocked from track, status, simulate & cancel (404)", async () => {
      const r1 = await api(`/api/orders/${orderLifecycle}/track`, { token: other.token });
      const r2 = await api(`/api/orders/${orderLifecycle}/status`, { token: other.token });
      const r3 = await api(`/api/orders/${orderLifecycle}/simulate-next`, { method: "POST", token: other.token });
      const r4 = await api(`/api/orders/${orderLifecycle}/cancel`, { method: "POST", token: other.token });
      assert.equal(r1.status, 404);
      assert.equal(r2.status, 404);
      assert.equal(r3.status, 404);
      assert.equal(r4.status, 404);
      return "404 ORDER_NOT_FOUND on all 4";
    });

    // 6-9, 14, 15, 16, 10. Full lifecycle PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED
    await check("6. PLACED advances to ACCEPTED", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.previousStatus, "PLACED");
      assert.equal(res.body.status, "ACCEPTED");
      assert.equal(res.body.canCancel, true);
      return "PLACED -> ACCEPTED";
    });

    await check("7. ACCEPTED advances to PREPARING (canCancel=false)", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.previousStatus, "ACCEPTED");
      assert.equal(res.body.status, "PREPARING");
      assert.equal(res.body.canCancel, false);
      return "ACCEPTED -> PREPARING";
    });

    await check("14. PREPARING cannot be cancelled per policy (409 ORDER_NOT_CANCELLABLE)", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, "ORDER_NOT_CANCELLABLE");
      return "409 ORDER_NOT_CANCELLABLE";
    });

    await check("8. PREPARING advances to OUT_FOR_DELIVERY", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.status, "OUT_FOR_DELIVERY");
      return "PREPARING -> OUT_FOR_DELIVERY";
    });

    await check("15. OUT_FOR_DELIVERY cannot be cancelled (409 ORDER_NOT_CANCELLABLE)", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 409);
      assert.equal(res.body.error, "ORDER_NOT_CANCELLABLE");
      return "409 ORDER_NOT_CANCELLABLE";
    });

    await check("9. OUT_FOR_DELIVERY advances to DELIVERED", async () => {
      const res = await api(`/api/orders/${orderLifecycle}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.status, "DELIVERED");
      assert.equal(res.body.isTerminal, true);
      return "OUT_FOR_DELIVERY -> DELIVERED";
    });

    await check("10 & 16. DELIVERED order cannot advance or cancel (409 ORDER_ALREADY_DELIVERED)", async () => {
      const adv = await api(`/api/orders/${orderLifecycle}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      const can = await api(`/api/orders/${orderLifecycle}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(adv.status, 409);
      assert.equal(adv.body.error, "ORDER_ALREADY_DELIVERED");
      assert.equal(can.status, 409);
      assert.equal(can.body.error, "ORDER_ALREADY_DELIVERED");
      return "both 409 ORDER_ALREADY_DELIVERED";
    });

    // 12, 17, 11. Cancel PLACED order, reject repeated cancel & advance
    const orderPlacedCancel = await placeOrder(owner.token);
    await check("12, 17 & 11. PLACED cancel succeeds, repeat cancel & advance rejected", async () => {
      const c1 = await api(`/api/orders/${orderPlacedCancel}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(c1.status, 200);
      assert.equal(c1.body.status, "CANCELLED");

      const c2 = await api(`/api/orders/${orderPlacedCancel}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      const adv = await api(`/api/orders/${orderPlacedCancel}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(c2.status, 409);
      assert.equal(c2.body.error, "ORDER_ALREADY_CANCELLED");
      assert.equal(adv.status, 409);
      assert.equal(adv.body.error, "ORDER_ALREADY_CANCELLED");
      return "CANCELLED, repeat & advance=409 ORDER_ALREADY_CANCELLED";
    });

    // 13. Cancel ACCEPTED order
    const orderAcceptedCancel = await placeOrder(owner.token);
    await check("13. ACCEPTED order can be cancelled", async () => {
      const adv = await api(`/api/orders/${orderAcceptedCancel}/simulate-next`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(adv.status, 200);
      assert.equal(adv.body.status, "ACCEPTED");

      const can = await api(`/api/orders/${orderAcceptedCancel}/cancel`, {
        method: "POST",
        token: owner.token,
      });
      assert.equal(can.status, 200);
      assert.equal(can.body.previousStatus, "ACCEPTED");
      assert.equal(can.body.status, "CANCELLED");
      return "ACCEPTED -> CANCELLED";
    });

    // 19 & 20. Concurrent simulate-next cannot skip stages
    const orderConcurrentAdv = await placeOrder(owner.token);
    await check("19-20. Concurrent simulate-next cannot skip stages", async () => {
      const [a1, a2] = await Promise.all([
        api(`/api/orders/${orderConcurrentAdv}/simulate-next`, {
          method: "POST",
          token: owner.token,
        }),
        api(`/api/orders/${orderConcurrentAdv}/simulate-next`, {
          method: "POST",
          token: owner.token,
        }),
      ]);
      const statuses = [a1.status, a2.status].sort();
      const [dbOrder] = await db
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, orderConcurrentAdv))
        .limit(1);

      // Because both read PLACED, atomic UPDATE lets at most ONE advance to ACCEPTED;
      // if sequential by network timing, final status must be ACCEPTED (not PREPARING unless both returned 200).
      if (statuses[0] === 200 && statuses[1] === 409) {
        assert.equal(dbOrder.status, "ACCEPTED");
        const loser = a1.status === 409 ? a1 : a2;
        assert.equal(loser.body.error, "INVALID_STATUS_TRANSITION");
        return "concurrent race blocked: [200,409], status=ACCEPTED";
      }
      // If requests serialized cleanly in HTTP arrival order, both 200 means 2 sequential steps -> PREPARING.
      assert.deepEqual(statuses, [200, 200]);
      assert.equal(dbOrder.status, "PREPARING");
      return "serialized cleanly: [200,200], status=PREPARING";
    });

    // 21. Concurrent cancel vs simulate-next results in consistent DB state
    const orderRace = await placeOrder(owner.token);
    await check("21. Concurrent cancel vs simulate-next preserves consistent state", async () => {
      const [adv, can] = await Promise.all([
        api(`/api/orders/${orderRace}/simulate-next`, {
          method: "POST",
          token: owner.token,
        }),
        api(`/api/orders/${orderRace}/cancel`, {
          method: "POST",
          token: owner.token,
        }),
      ]);
      const [dbOrder] = await db
        .select({ status: orders.status })
        .from(orders)
        .where(eq(orders.id, orderRace))
        .limit(1);

      assert.ok(
        ["ACCEPTED", "CANCELLED"].includes(dbOrder.status),
        `Unexpected final status: ${dbOrder.status}`,
      );
      if (adv.status === 409) {
        assert.equal(adv.body.error, "ORDER_ALREADY_CANCELLED");
        assert.equal(dbOrder.status, "CANCELLED");
      }
      return `adv=${adv.status}, can=${can.status}, final=${dbOrder.status}`;
    });

    // 22. Order history status filter
    await check("22. Order history ?status= filtering works", async () => {
      const cancelled = await api("/api/orders?status=CANCELLED", { token: owner.token });
      const delivered = await api("/api/orders?status=delivered", { token: owner.token }); // case-insensitive
      const invalid = await api("/api/orders?status=FLYING", { token: owner.token });
      assert.equal(cancelled.status, 200);
      assert.ok((cancelled.body.orders as Array<{ status: string }>).every((o) => o.status === "CANCELLED"));
      assert.ok((cancelled.body.total as number) >= 2);
      assert.equal(delivered.status, 200);
      assert.equal(delivered.body.total, 1);
      assert.equal(invalid.status, 400);
      return `cancelled=${cancelled.body.total}, delivered=${delivered.body.total}, invalid=400`;
    });

    // 25. API regression checks
    await check("25. REGRESSION Phases 1.1-1.3", async () => {
      const h = await api("/health");
      const r = await api("/api/restaurants");
      const m = await api("/api/restaurants/R001/menu");
      const d = await api("/api/dishes/D0001");
      const me = await api("/api/auth/me", { token: owner.token });
      assert.equal(h.status, 200);
      assert.equal(r.body.count, 120);
      assert.equal(m.body.count, 25);
      assert.equal((d.body.dish as { allergenMetadataStatus: string }).allergenMetadataStatus, "MISSING");
      assert.equal(me.status, 200);
      return "health/restaurants/menu/dish/auth ok";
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
