import { getRestaurantById } from "./restaurant.service.js";
import {
  queryMenuDishes,
  type DishFilters,
  type DishQueryResult,
  type DishRecord,
} from "./dish.service.js";

export interface RestaurantMenuResult extends DishQueryResult<DishRecord> {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    openHours: string;
    isOpen: boolean;
    priceBand: number;
    lat: number;
    lng: number;
  };
}

export async function getRestaurantMenu(
  restaurantId: string,
  filters: Omit<DishFilters, "restaurantId" | "city" | "cuisine" | "isOpen">,
): Promise<RestaurantMenuResult | null> {
  const restaurant = await getRestaurantById(restaurantId);

  if (!restaurant) {
    return null;
  }

  const menu = await queryMenuDishes({
    ...filters,
    restaurantId: restaurant.id,
    paginateByDefault: false,
  });

  return {
    restaurant: {
      id: restaurant.id,
      name: restaurant.name,
      city: restaurant.city,
      cuisine: restaurant.cuisine,
      rating: restaurant.rating,
      openHours: restaurant.openHours,
      isOpen: restaurant.isOpen,
      priceBand: restaurant.priceBand,
      lat: restaurant.lat,
      lng: restaurant.lng,
    },
    ...menu,
  };
}
