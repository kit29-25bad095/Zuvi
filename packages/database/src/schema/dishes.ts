import {
  pgTable,
  varchar,
  text,
  integer,
  boolean,
  doublePrecision,
} from "drizzle-orm/pg-core";
import { restaurants } from "./restaurants.js";

export const dishes = pgTable("dishes", {
  id: varchar("id", { length: 10 }).primaryKey(),

  restaurantId: varchar("restaurant_id", { length: 10 })
    .notNull()
    .references(() => restaurants.id),

  name: varchar("name", { length: 255 }).notNull(),
  vegType: varchar("veg_type", { length: 20 }).notNull(),
  jainFriendly: boolean("jain_friendly").notNull(),
  spiceLevel: integer("spice_level").notNull(),
  allergens: text("allergens").array().notNull(),
  price: integer("price").notNull(),
  prepMinutes: integer("prep_minutes").notNull(),
  rating: doublePrecision("rating").notNull(),
});
