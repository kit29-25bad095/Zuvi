import { sql } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  integer,
  timestamp,
  check,
} from "drizzle-orm/pg-core";
import { users } from "./users.js";

export const dietEnum = pgEnum("diet_type", [
  "veg",
  "jain",
  "eggetarian",
  "nonveg",
]);

export const userProfiles = pgTable(
  "user_profiles",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .unique("user_profiles_user_id_unique")
      .references(() => users.id, { onDelete: "cascade" }),
    fullName: varchar("full_name", { length: 255 }).notNull().default(""),
    diet: dietEnum("diet").notNull(),
    allergens: text("allergens")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
    defaultBudget: integer("default_budget"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    check(
      "user_profiles_default_budget_positive",
      sql`${table.defaultBudget} IS NULL OR ${table.defaultBudget} > 0`,
    ),
  ],
);
