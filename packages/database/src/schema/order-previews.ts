import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  jsonb,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";
import { carts } from "./carts.js";

export const orderPreviewStatusEnum = pgEnum("order_preview_status", [
  "pending",
  "confirmed",
  "consumed",
  "invalidated",
  "expired",
]);

export const orderPreviews = pgTable(
  "order_previews",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cartId: uuid("cart_id")
      .notNull()
      .references(() => carts.id, { onDelete: "cascade" }),
    confirmationId: varchar("confirmation_id", { length: 128 })
      .notNull()
      .unique("order_previews_confirmation_id_unique"),
    cartSnapshot: jsonb("cart_snapshot")
      .$type<Record<string, unknown>>()
      .notNull(),
    assuranceReport: jsonb("assurance_report")
      .$type<Record<string, unknown>>()
      .notNull(),
    status: orderPreviewStatusEnum("status").notNull().default("pending"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("order_previews_user_id_idx").on(table.userId),
    index("order_previews_cart_id_idx").on(table.cartId),
    index("order_previews_status_expires_idx").on(table.status, table.expiresAt),
  ],
);
