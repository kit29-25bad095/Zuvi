import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/pg-core";
import { carts } from "./carts.js";
import { dishes } from "./dishes.js";

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    dishId: varchar("dish_id", { length: 10 })
      .notNull()
      .references(() => dishes.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    uniqueIndex("cart_items_cart_dish_unique_idx").on(
      table.cartId,
      table.dishId,
    ),
    index("cart_items_cart_id_idx").on(table.cartId),
    index("cart_items_dish_id_idx").on(table.dishId),
    check("cart_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);
