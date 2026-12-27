import { z } from "zod";

export const DIET_VALUES = ["veg", "jain", "eggetarian", "nonveg"] as const;
export type DietType = (typeof DIET_VALUES)[number];

export const DIET_OPTIONS: ReadonlyArray<{
  value: DietType;
  label: string;
  description: string;
}> = [
  { value: "jain", label: "Jain", description: "Strictest vegetarian profile (no root vegetables)" },
  { value: "veg", label: "Vegetarian", description: "Plant-based and dairy dishes only" },
  { value: "eggetarian", label: "Eggetarian", description: "Vegetarian dishes plus eggs" },
  { value: "nonveg", label: "Non-vegetarian", description: "All dietary categories permitted" },
];

export const DIET_PERMISSIVENESS: Record<DietType, number> = {
  jain: 0,
  veg: 1,
  eggetarian: 2,
  nonveg: 3,
};

export function isDietRelaxation(previous: DietType, next: DietType): boolean {
  return DIET_PERMISSIVENESS[next] > DIET_PERMISSIVENESS[previous];
}

export function getRemovedAllergens(previous: readonly string[], next: readonly string[]): string[] {
  const nextSet = new Set(next.map((a) => a.trim().toLowerCase()));
  return previous
    .map((a) => a.trim().toLowerCase())
    .filter((a) => a.length > 0 && !nextSet.has(a));
}

export const RESTRICTION_TYPE_VALUES = [
  "exclude_dish_keyword",
  "exclude_ingredient",
  "exclude_cuisine",
  "custom",
] as const;
export type RestrictionType = (typeof RESTRICTION_TYPE_VALUES)[number];

export const RESTRICTION_TYPE_LABELS: Record<RestrictionType, string> = {
  exclude_dish_keyword: "Exclude dish keyword",
  exclude_ingredient: "Exclude ingredient",
  exclude_cuisine: "Exclude cuisine",
  custom: "Custom restriction",
};

export type ConstraintPriority = "hard" | "soft";
export type ConstraintSource = "profile" | "user_explicit" | "conversation" | "system_policy";

export const uuidSchema = z.string().uuid("Invalid ID format.");

export const dietSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.enum(DIET_VALUES));

export const allergenEntrySchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Allergen entry cannot be empty.")
  .max(50, "Allergen entry must be 50 characters or fewer.")
  .regex(/^[a-z_]+$/, "Use lowercase letters and underscores only (e.g., peanut, tree_nuts).");

export const allergensArraySchema = z
  .array(allergenEntrySchema)
  .max(25, "You can specify up to 25 allergens.");

export const signupSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(255),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(128, "Password must be 128 characters or fewer."),
    fullName: z.string().trim().max(255).optional(),
    diet: dietSchema.optional(),
    allergens: allergensArraySchema.optional(),
    defaultBudget: z
      .number()
      .int("Budget must be a whole number.")
      .positive("Budget must be greater than zero.")
      .max(1_000_000, "Budget is too high.")
      .nullable()
      .optional(),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address.").max(255),
    password: z.string().min(1, "Password is required.").max(128),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().max(255).optional(),
    diet: dietSchema.optional(),
    allergens: allergensArraySchema.optional(),
    defaultBudget: z
      .number()
      .int("Budget must be a whole number.")
      .positive("Budget must be greater than zero.")
      .max(1_000_000, "Budget is too high.")
      .nullable()
      .optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one profile field to update.",
  });

export const createAddressSchema = z
  .object({
    label: z.string().trim().min(1, "Label cannot be empty.").max(100).optional(),
    addressLine: z.string().trim().min(1, "Address line is required.").max(500),
    city: z.string().trim().min(1, "City is required.").max(100),
    latitude: z
      .number()
      .finite("Latitude must be a valid number.")
      .min(-90, "Latitude must be between -90 and 90.")
      .max(90, "Latitude must be between -90 and 90."),
    longitude: z
      .number()
      .finite("Longitude must be a valid number.")
      .min(-180, "Longitude must be between -180 and 180.")
      .max(180, "Longitude must be between -180 and 180."),
    isDefault: z.boolean().optional(),
  })
  .strict();

export const updateAddressSchema = z
  .object({
    label: z.string().trim().min(1, "Label cannot be empty.").max(100).optional(),
    addressLine: z.string().trim().min(1, "Address line cannot be empty.").max(500).optional(),
    city: z.string().trim().min(1, "City cannot be empty.").max(100).optional(),
    latitude: z.number().finite().min(-90).max(90).optional(),
    longitude: z.number().finite().min(-180).max(180).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "Provide at least one address field to update.",
  });

export const restrictionTypeSchema = z.enum(RESTRICTION_TYPE_VALUES);
export const prioritySchema = z.enum(["hard", "soft"]);
export const positiveVersionSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const restrictionIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/, "Invalid restriction ID.");

export const spicePreferenceInputSchema = z
  .object({
    min: z.number().int().min(0).max(5).optional(),
    max: z.number().int().min(0).max(5).optional(),
    priority: prioritySchema.optional(),
  })
  .strict()
  .refine(
    (sp) => sp.min === undefined || sp.max === undefined || sp.min <= sp.max,
    { message: "Minimum spice level cannot exceed maximum spice level." }
  );

export const updateLedgerSchema = z
  .object({
    expectedVersion: positiveVersionSchema.optional(),
    maxDeliveryMinutes: z
      .number()
      .int("Delivery time must be a whole number of minutes.")
      .positive("Delivery time must be positive.")
      .max(240, "Delivery time must be 240 minutes or less.")
      .nullable()
      .optional(),
    preferredCuisines: z
      .array(z.string().trim().min(1).max(100))
      .max(10, "You can list up to 10 preferred cuisines.")
      .optional(),
    cuisinePriority: prioritySchema.optional(),
    spicePreference: spicePreferenceInputSchema.nullable().optional(),
    explicitSafetyOverride: z.boolean().optional(),
  })
  .strict();

export const addRestrictionRequestSchema = z
  .object({
    type: restrictionTypeSchema,
    value: z.string().trim().min(1, "Restriction value is required.").max(100),
    priority: prioritySchema.optional(),
    expectedVersion: positiveVersionSchema.optional(),
  })
  .strict();

export const resolveConflictsSchema = z
  .object({
    expectedVersion: positiveVersionSchema.optional(),
  })
  .strict();

export const deleteRestrictionQuerySchema = z.object({
  explicitSafetyOverride: z.enum(["true", "false"]).optional(),
  expectedVersion: z
    .string()
    .trim()
    .regex(/^[1-9]\d*$/, "expectedVersion must be a positive integer.")
    .transform((val) => Number.parseInt(val, 10))
    .refine((n) => Number.isSafeInteger(n) && n > 0, {
      message: "expectedVersion must be a valid positive integer.",
    })
    .optional(),
});

/**
 * Prevents open redirects by allowing only internal relative paths.
 */
export function sanitizeRedirectPath(raw: string | null | undefined, fallback = "/account"): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\") ||
    trimmed.includes("://") ||
    /[\u0000-\u001F\u007F]/.test(trimmed)
  ) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "http://zuvi.local");
    if (parsed.origin !== "http://zuvi.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export interface ZuviUser {
  id: string;
  email: string;
  createdAt: string;
  updatedAt: string;
}

export interface ZuviProfile {
  id: string;
  userId: string;
  fullName: string;
  diet: DietType;
  allergens: string[];
  defaultBudget: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ZuviAddress {
  id: string;
  userId: string;
  label: string;
  addressLine: string;
  city: string;
  latitude: number;
  longitude: number;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SpicePreference {
  min?: number;
  max?: number;
  priority: ConstraintPriority;
  source: ConstraintSource;
  updatedAt: string;
}

export interface ExplicitRestriction {
  id: string;
  type: RestrictionType;
  value: string;
  priority: ConstraintPriority;
  source: ConstraintSource;
  createdAt: string;
}

export interface ConstraintConflict {
  field: string;
  existingValue: unknown;
  requestedValue: unknown;
  reason: string;
  resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT";
}

export interface ConstraintLedger {
  version: 1;
  ledgerVersion?: number;
  userId: string;
  diet: DietType;
  dietSource: ConstraintSource;
  declaredAllergens: string[];
  allergensSource: ConstraintSource;
  jainRequired: boolean;
  maxBudget: number | null;
  maxBudgetSource: ConstraintSource | null;
  maxDeliveryMinutes: number | null;
  maxDeliverySource: ConstraintSource | null;
  preferredCuisines: string[];
  cuisinePriority: ConstraintPriority;
  spicePreference: SpicePreference | null;
  explicitRestrictions: ExplicitRestriction[];
  conflicts: ConstraintConflict[];
  createdAt: string;
  updatedAt: string;
}

export interface BffErrorDetail {
  field: string;
  message: string;
}

export interface BffErrorPayload {
  success: false;
  error: string;
  message: string;
  details?: BffErrorDetail[];
}
