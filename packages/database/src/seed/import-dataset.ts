import dotenv from "dotenv";
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const currentDir = dirname(fileURLToPath(import.meta.url));

dotenv.config({
  path: resolve(currentDir, "../../../../.env"),
});

interface RestaurantInput {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface DishInput {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

async function main() {
  const dataDirectory = resolve(currentDir, "../../../../data/raw");

  const restaurantsData = JSON.parse(
    await readFile(resolve(dataDirectory, "restaurants.json"), "utf-8"),
  ) as RestaurantInput[];

  const dishesData = JSON.parse(
    await readFile(resolve(dataDirectory, "dishes.json"), "utf-8"),
  ) as DishInput[];

  if (!Array.isArray(restaurantsData) || !Array.isArray(dishesData)) {
    throw new Error("Dataset files must contain JSON arrays.");
  }

  if (restaurantsData.length !== 120 || dishesData.length !== 3000) {
    throw new Error(
      `Unexpected dataset size: ${restaurantsData.length} restaurants, ${dishesData.length} dishes.`,
    );
  }

  if (
    restaurantsData.some(
      (item) =>
        !item.id ||
        typeof item.is_open !== "boolean" ||
        typeof item.lat !== "number" ||
        typeof item.lng !== "number",
    )
  ) {
    throw new Error("Restaurant dataset contains invalid required fields.");
  }

  if (
    dishesData.some(
      (item) =>
        !item.id ||
        !item.restaurant_id ||
        !Array.isArray(item.allergens),
    )
  ) {
    throw new Error("Dish dataset contains invalid required fields.");
  }

  // Load database modules after dotenv has loaded DATABASE_URL.
  const { db } = await import("../client.js");
  const { restaurants, dishes } = await import("../schema/index.js");

  console.log(`Found ${restaurantsData.length} restaurants.`);
  console.log(`Found ${dishesData.length} dishes.`);

  // Insert restaurants first because dishes reference them.
  const restaurantRows = restaurantsData.map((item) => ({
    id: item.id,
    name: item.name,
    city: item.city,
    cuisine: item.cuisine,
    description: item.description,
    lat: item.lat,
    lng: item.lng,
    rating: item.rating,
    openHours: item.open_hours,
    isOpen: item.is_open,
    priceBand: item.price_band,
  }));

  for (let i = 0; i < restaurantRows.length; i += 500) {
    await db
      .insert(restaurants)
      .values(restaurantRows.slice(i, i + 500))
      .onConflictDoNothing();
  }

  console.log("Restaurant import completed.");

  // Insert dishes after restaurants.
  const dishRows = dishesData.map((item) => ({
    id: item.id,
    restaurantId: item.restaurant_id,
    name: item.name,
    vegType: item.veg_type,
    jainFriendly: item.jain_friendly,
    spiceLevel: item.spice_level,
    allergens: item.allergens,
    price: item.price,
    prepMinutes: item.prep_minutes,
    rating: item.rating,
  }));

  for (let i = 0; i < dishRows.length; i += 500) {
    await db
      .insert(dishes)
      .values(dishRows.slice(i, i + 500))
      .onConflictDoNothing();
  }

  console.log("Dish import completed.");
  console.log("Dataset import finished successfully.");
}

main().catch((error) => {
  console.error("Dataset import failed:", error);
  process.exitCode = 1;
});