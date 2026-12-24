import { db, eq, userProfiles, users } from "@zuvi/database";
import { AppError } from "../utils/errors.js";
import type { DietType } from "./auth.service.js";

export interface UpdateProfileInput {
  fullName?: string;
  diet?: DietType;
  allergens?: string[];
  defaultBudget?: number | null;
}

function normalizeAllergens(allergens: string[]): string[] {
  return [...new Set(allergens.map((item) => item.trim().toLowerCase()).filter(Boolean))];
}

export async function getProfileByUserId(userId: string) {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!user) {
    throw new AppError("NOT_FOUND", 404, "User not found");
  }

  const [profile] = await db
    .select({
      id: userProfiles.id,
      userId: userProfiles.userId,
      fullName: userProfiles.fullName,
      diet: userProfiles.diet,
      allergens: userProfiles.allergens,
      defaultBudget: userProfiles.defaultBudget,
      createdAt: userProfiles.createdAt,
      updatedAt: userProfiles.updatedAt,
    })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  if (!profile) {
    throw new AppError("NOT_FOUND", 404, "User profile not found");
  }

  return { user, profile };
}

export async function updateProfileByUserId(
  userId: string,
  input: UpdateProfileInput,
) {
  const [existing] = await db
    .select({
      id: userProfiles.id,
    })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  if (!existing) {
    throw new AppError("NOT_FOUND", 404, "User profile not found");
  }

  const patch: Partial<typeof userProfiles.$inferInsert> = {
    updatedAt: new Date(),
  };

  if (input.fullName !== undefined) {
    patch.fullName = input.fullName.trim();
  }
  if (input.diet !== undefined) {
    patch.diet = input.diet;
  }
  if (input.allergens !== undefined) {
    patch.allergens = normalizeAllergens(input.allergens);
  }
  if (input.defaultBudget !== undefined) {
    patch.defaultBudget = input.defaultBudget;
  }

  const [updated] = await db
    .update(userProfiles)
    .set(patch)
    .where(eq(userProfiles.userId, userId))
    .returning({
      id: userProfiles.id,
      userId: userProfiles.userId,
      fullName: userProfiles.fullName,
      diet: userProfiles.diet,
      allergens: userProfiles.allergens,
      defaultBudget: userProfiles.defaultBudget,
      createdAt: userProfiles.createdAt,
      updatedAt: userProfiles.updatedAt,
    });

  return updated;
}
