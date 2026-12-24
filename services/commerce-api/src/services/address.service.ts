import {
  addresses,
  and,
  db,
  desc,
  eq,
  ne,
} from "@zuvi/database";
import { AppError, getPostgresErrorCode } from "../utils/errors.js";

export interface CreateAddressInput {
  label?: string;
  addressLine: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault?: boolean;
}

export interface UpdateAddressInput {
  label?: string;
  addressLine?: string;
  city?: string;
  latitude?: number;
  longitude?: number;
  isDefault?: boolean;
}

const addressSelect = {
  id: addresses.id,
  userId: addresses.userId,
  label: addresses.label,
  addressLine: addresses.addressLine,
  city: addresses.city,
  latitude: addresses.latitude,
  longitude: addresses.longitude,
  isDefault: addresses.isDefault,
  createdAt: addresses.createdAt,
  updatedAt: addresses.updatedAt,
};

export async function listAddresses(userId: string) {
  return db
    .select(addressSelect)
    .from(addresses)
    .where(eq(addresses.userId, userId))
    .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
}

export async function getAddressByIdForUser(
  userId: string,
  addressId: string,
) {
  const [address] = await db
    .select(addressSelect)
    .from(addresses)
    .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
    .limit(1);

  if (!address) {
    throw new AppError("NOT_FOUND", 404, "Address not found");
  }

  return address;
}

async function clearUserDefaultAddress(
  userId: string,
  excludeAddressId?: string,
) {
  const condition = excludeAddressId
    ? and(
        eq(addresses.userId, userId),
        eq(addresses.isDefault, true),
        ne(addresses.id, excludeAddressId),
      )
    : and(eq(addresses.userId, userId), eq(addresses.isDefault, true));

  await db
    .update(addresses)
    .set({ isDefault: false, updatedAt: new Date() })
    .where(condition);
}

export async function createAddress(
  userId: string,
  input: CreateAddressInput,
) {
  const existing = await listAddresses(userId);
  const shouldBeDefault = existing.length === 0 || input.isDefault === true;

  if (shouldBeDefault && existing.some((a) => a.isDefault)) {
    await clearUserDefaultAddress(userId);
  }

  const [created] = await db
    .insert(addresses)
    .values({
      userId,
      label: input.label?.trim() || "Home",
      addressLine: input.addressLine.trim(),
      city: input.city.trim(),
      latitude: input.latitude,
      longitude: input.longitude,
      isDefault: shouldBeDefault,
    })
    .returning(addressSelect);

  return created;
}

export async function updateAddress(
  userId: string,
  addressId: string,
  input: UpdateAddressInput,
) {
  const existing = await getAddressByIdForUser(userId, addressId);

  if (input.isDefault === true && !existing.isDefault) {
    await clearUserDefaultAddress(userId, addressId);
  }

  const patch: Partial<typeof addresses.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.label !== undefined) patch.label = input.label.trim();
  if (input.addressLine !== undefined) patch.addressLine = input.addressLine.trim();
  if (input.city !== undefined) patch.city = input.city.trim();
  if (input.latitude !== undefined) patch.latitude = input.latitude;
  if (input.longitude !== undefined) patch.longitude = input.longitude;
  if (input.isDefault !== undefined) patch.isDefault = input.isDefault;

  const [updated] = await db
    .update(addresses)
    .set(patch)
    .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
    .returning(addressSelect);

  if (!updated) {
    throw new AppError("NOT_FOUND", 404, "Address not found");
  }

  return updated;
}

export async function setDefaultAddress(userId: string, addressId: string) {
  await getAddressByIdForUser(userId, addressId);
  await clearUserDefaultAddress(userId, addressId);

  const [updated] = await db
    .update(addresses)
    .set({ isDefault: true, updatedAt: new Date() })
    .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)))
    .returning(addressSelect);

  if (!updated) {
    throw new AppError("NOT_FOUND", 404, "Address not found");
  }

  return updated;
}

export async function deleteAddress(userId: string, addressId: string) {
  const existing = await getAddressByIdForUser(userId, addressId);

  try {
    await db
      .delete(addresses)
      .where(and(eq(addresses.id, addressId), eq(addresses.userId, userId)));
  } catch (error) {
    const code = getPostgresErrorCode(error);
    if (code === "23001" || code === "23503") {
      throw new AppError(
        "ADDRESS_IN_USE",
        409,
        "Cannot delete an address linked to existing orders",
      );
    }
    throw error;
  }

  if (existing.isDefault) {
    const remaining = await listAddresses(userId);
    if (remaining.length > 0 && !remaining.some((a) => a.isDefault)) {
      await db
        .update(addresses)
        .set({ isDefault: true, updatedAt: new Date() })
        .where(
          and(
            eq(addresses.id, remaining[0].id),
            eq(addresses.userId, userId),
          ),
        );
    }
  }

  return { deletedId: addressId };
}
