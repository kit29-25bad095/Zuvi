import { sql } from "drizzle-orm";
import {
  pgTable,
  uuid,
  integer,
  varchar,
  text,
  jsonb,
  timestamp,
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const userConstraintLedgers = pgTable(
  "user_constraint_ledgers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .unique("user_constraint_ledgers_user_id_unique")
      .references(() => users.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(1),
    maxDeliveryMinutes: integer("max_delivery_minutes"),
    preferredCuisines: text("preferred_cuisines")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    cuisinePriority: varchar("cuisine_priority", { length: 10 })
      .notNull()
      .default("soft"),
    spicePreference: jsonb("spice_preference").$type<Record<string, unknown> | null>(),
    explicitRestrictions: jsonb("explicit_restrictions")
      .$type<Array<Record<string, unknown>>>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    conflicts: jsonb("conflicts")
      .$type<Array<Record<string, unknown>>>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check("user_constraint_ledgers_version_positive", sql`${table.version} > 0`),
    check(
      "user_constraint_ledgers_max_eta_positive",
      sql`${table.maxDeliveryMinutes} IS NULL OR ${table.maxDeliveryMinutes} > 0`,
    ),
    check(
      "user_constraint_ledgers_cuisine_priority_valid",
      sql`${table.cuisinePriority} IN ('hard', 'soft')`,
    ),
  ],
);
