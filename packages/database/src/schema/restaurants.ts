import {
  pgTable,
  varchar,
  text,
  doublePrecision,
  integer,
  boolean,
} from "drizzle-orm/pg-core";

export const restaurants = pgTable("restaurants", {
  id: varchar("id", { length: 10 }).primaryKey(),
  name: varchar("name", { length: 255 }).notNull(),
  city: varchar("city", { length: 100 }).notNull(),
  cuisine: varchar("cuisine", { length: 100 }).notNull(),
  description: text("description").notNull(),
  lat: doublePrecision("lat").notNull(),
  lng: doublePrecision("lng").notNull(),
  rating: doublePrecision("rating").notNull(),
  openHours: varchar("open_hours", { length: 100 }).notNull(),
  isOpen: boolean("is_open").notNull().default(false),
  priceBand: integer("price_band").notNull(),
});
