import { z } from "zod";

export const evalDietSchema = z.enum(["veg", "jain", "eggetarian", "nonveg"]);

export const evalAllergensArraySchema = z
  .array(
    z
      .string()
      .trim()
      .min(1, "Allergen entry cannot be empty")
      .max(50, "Allergen entry is too long")
      .regex(/^[A-Za-z_]+$/, "Allergens must contain only letters and underscores"),
  )
  .max(25, "Too many allergens specified");

export const evalProfileSchema = z
  .object({
    diet: evalDietSchema,
    allergens: evalAllergensArraySchema.default([]),
    city: z.string().trim().min(1, "city is required").max(100),
    budget: z
      .number()
      .int("budget must be an integer")
      .positive("budget must be positive")
      .max(1_000_000)
      .nullable()
      .optional(),
  })
  .strict();

export const nestedEvalTokenRequestSchema = z
  .object({
    profile: evalProfileSchema,
  })
  .strict();

export const evalTokenRequestSchema = z.union([
  nestedEvalTokenRequestSchema,
  evalProfileSchema,
]);

export type EvalProfileInput = z.infer<typeof evalProfileSchema>;

/**
 * Validates POST /api/eval/token payloads while accepting both:
 * 1. Official competition nested shape: { profile: { diet, allergens, city, budget } }
 * 2. Legacy flat shape: { diet, allergens, city, budget }
 * Both variants enforce .strict() so unknown fields (userId, role, email, etc.) are rejected.
 */
export function parseEvalTokenRequest(
  body: unknown,
):
  | { readonly success: true; readonly data: EvalProfileInput }
  | {
      readonly success: false;
      readonly details: ReadonlyArray<{ readonly field: string; readonly message: string }>;
    } {
  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return {
      success: false,
      details: [{ field: "body", message: "Request body must be a JSON object" }],
    };
  }

  const schema = "profile" in body ? nestedEvalTokenRequestSchema : evalProfileSchema;
  const parsed = schema.safeParse(body);

  if (!parsed.success) {
    return {
      success: false,
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join(".") || "body",
        message: issue.message,
      })),
    };
  }

  const data = "profile" in parsed.data ? parsed.data.profile : parsed.data;
  return { success: true, data };
}
