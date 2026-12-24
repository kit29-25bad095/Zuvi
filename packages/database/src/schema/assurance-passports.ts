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
import { orderPreviews } from "./order-previews.js";

export const assuranceStatusEnum = pgEnum("assurance_status", [
  "PASS",
  "BLOCK",
  "UNCERTAIN",
]);

export const passportValidityStatusEnum = pgEnum("passport_validity_status", [
  "active",
  "invalidated",
]);

export const assurancePassports = pgTable(
  "assurance_passports",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    cartId: uuid("cart_id").references(() => carts.id, { onDelete: "cascade" }),
    orderPreviewId: uuid("order_preview_id").references(
      () => orderPreviews.id,
      { onDelete: "set null" },
    ),
    overallStatus: assuranceStatusEnum("overall_status").notNull(),
    validityStatus: passportValidityStatusEnum("validity_status")
      .notNull()
      .default("active"),
    engineVersion: varchar("engine_version", { length: 32 }).notNull(),
    snapshotHash: varchar("snapshot_hash", { length: 64 }).notNull(),
    passport: jsonb("passport").$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("assurance_passports_user_id_idx").on(table.userId),
    index("assurance_passports_user_cart_created_idx").on(
      table.userId,
      table.cartId,
      table.createdAt,
    ),
    index("assurance_passports_preview_id_idx").on(table.orderPreviewId),
  ],
);
