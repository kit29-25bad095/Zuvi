import { randomBytes, randomUUID } from "node:crypto";
import {
  addresses,
  db,
  eq,
  userProfiles,
  users,
} from "@zuvi/database";
import { AppError, getPostgresErrorCode } from "../utils/errors.js";
import {
  hashEvalPassword,
  hashPassword,
  verifyPassword,
} from "../utils/password.js";
import { createAccessToken } from "../utils/token.js";

export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export interface SignupInput {
  email: string;
  password: string;
  fullName?: string;
  diet?: DietType;
  allergens?: string[];
  defaultBudget?: number | null;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface EvalTokenInput {
  diet: DietType;
  allergens: string[];
  city: string;
  budget?: number | null;
}

const CITY_CENTROIDS: Record<string, { city: string; lat: number; lng: number }> = {
  bengaluru: { city: "Bengaluru", lat: 12.96801, lng: 77.5871 },
  mumbai: { city: "Mumbai", lat: 19.05897, lng: 72.87822 },
  delhi: { city: "Delhi", lat: 28.62248, lng: 77.21457 },
  hyderabad: { city: "Hyderabad", lat: 17.38923, lng: 78.48036 },
  pune: { city: "Pune", lat: 18.51159, lng: 73.87447 },
  chennai: { city: "Chennai", lat: 13.06893, lng: 80.27467 },
};

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function normalizeAllergens(allergens: string[] | undefined): string[] {
  if (!allergens || allergens.length === 0) {
    return [];
  }
  return [...new Set(allergens.map((item) => item.trim().toLowerCase()).filter(Boolean))];
}

function resolveCityLocation(city: string): {
  city: string;
  lat: number;
  lng: number;
} {
  const trimmed = city.trim();
  const known = CITY_CENTROIDS[trimmed.toLowerCase()];
  if (known) {
    return known;
  }
  // Fallback to Bengaluru center for unknown city labels while preserving requested city text.
  return { city: trimmed, lat: 12.96801, lng: 77.5871 };
}

export async function signupUser(input: SignupInput) {
  const email = normalizeEmail(input.email);
  const passwordHash = await hashPassword(input.password);
  const allergens = normalizeAllergens(input.allergens);

  let createdUserId: string | undefined;

  try {
    const [createdUser] = await db
      .insert(users)
      .values({
        email,
        passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
      });

    createdUserId = createdUser.id;

    const [createdProfile] = await db
      .insert(userProfiles)
      .values({
        userId: createdUser.id,
        fullName: input.fullName?.trim() ?? "",
        diet: input.diet ?? "veg",
        allergens,
        defaultBudget: input.defaultBudget ?? null,
      })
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

    const { token, expiresIn } = createAccessToken({
      id: createdUser.id,
      email: createdUser.email,
    });

    return {
      token,
      expiresIn,
      user: createdUser,
      profile: createdProfile,
    };
  } catch (error) {
    if (createdUserId) {
      await db.delete(users).where(eq(users.id, createdUserId)).catch(() => {
        // Best-effort cleanup if profile creation failed on neon-http.
      });
    }

    if (getPostgresErrorCode(error) === "23505") {
      throw new AppError(
        "EMAIL_EXISTS",
        409,
        "An account with this email already exists",
      );
    }

    throw error;
  }
}

export async function loginUser(input: LoginInput) {
  const email = normalizeEmail(input.email);

  const [userRow] = await db
    .select({
      id: users.id,
      email: users.email,
      passwordHash: users.passwordHash,
      createdAt: users.createdAt,
      updatedAt: users.updatedAt,
    })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!userRow) {
    throw new AppError(
      "INVALID_CREDENTIALS",
      401,
      "Invalid email or password",
    );
  }

  const passwordMatches = await verifyPassword(
    input.password,
    userRow.passwordHash,
  );

  if (!passwordMatches) {
    throw new AppError(
      "INVALID_CREDENTIALS",
      401,
      "Invalid email or password",
    );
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
    .where(eq(userProfiles.userId, userRow.id))
    .limit(1);

  const { token, expiresIn } = createAccessToken({
    id: userRow.id,
    email: userRow.email,
  });

  return {
    token,
    expiresIn,
    user: {
      id: userRow.id,
      email: userRow.email,
      createdAt: userRow.createdAt,
      updatedAt: userRow.updatedAt,
    },
    profile: profile ?? null,
  };
}

export async function getAuthenticatedAccount(userId: string) {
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

  return {
    user,
    profile: profile ?? null,
  };
}

export async function createEvalUserAndToken(
  input: EvalTokenInput,
): Promise<{ token: string }> {
  const evalEmail = `eval-${randomUUID()}@eval.zuvi.local`;
  const randomSecretPassword = randomBytes(32).toString("hex");
  const passwordHash = await hashEvalPassword(randomSecretPassword);
  const allergens = normalizeAllergens(input.allergens);
  const location = resolveCityLocation(input.city);

  let createdUserId: string | undefined;

  try {
    const [createdUser] = await db
      .insert(users)
      .values({
        email: evalEmail,
        passwordHash,
      })
      .returning({
        id: users.id,
        email: users.email,
      });

    createdUserId = createdUser.id;

    await db.insert(userProfiles).values({
      userId: createdUser.id,
      fullName: "Evaluation User",
      diet: input.diet,
      allergens,
      defaultBudget: input.budget ?? null,
    });

    await db.insert(addresses).values({
      userId: createdUser.id,
      label: "Eval Default",
      addressLine: `${location.city} Evaluation Center`,
      city: location.city,
      latitude: location.lat,
      longitude: location.lng,
      isDefault: true,
    });

    const { token } = createAccessToken({
      id: createdUser.id,
      email: createdUser.email,
    });

    return { token };
  } catch (error) {
    if (createdUserId) {
      await db.delete(users).where(eq(users.id, createdUserId)).catch(() => {
        // Best-effort cleanup if eval profile/address setup failed.
      });
    }
    throw error;
  }
}
