import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  integer,
  timestamp,
  index,
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { addresses } from "./addresses.js";

export const orderStatusEnum = pgEnum("order_status", [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
]);

export const orders = pgTable(
  "orders",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    addressId: uuid("address_id")
      .notNull()
      .references(() => addresses.id, { onDelete: "restrict" }),
    status: orderStatusEnum("status").notNull().default("PLACED"),
    subtotal: integer("subtotal").notNull(),
    deliveryFee: integer("delivery_fee").notNull().default(0),
    total: integer("total").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("orders_user_id_idx").on(table.userId),
    index("orders_status_idx").on(table.status),
    index("orders_user_created_idx").on(table.userId, table.createdAt),
    check("orders_subtotal_non_negative", sql`${table.subtotal} >= 0`),
    check("orders_delivery_fee_non_negative", sql`${table.deliveryFee} >= 0`),
    check("orders_total_non_negative", sql`${table.total} >= 0`),
    check(
      "orders_total_matches_components",
      sql`${table.total} = ${table.subtotal} + ${table.deliveryFee}`,
    ),
  ],
);
