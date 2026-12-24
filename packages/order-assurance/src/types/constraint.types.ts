export type DietType = "veg" | "jain" | "eggetarian" | "nonveg";

export type ConstraintSource =
  | "profile"
  | "user_explicit"
  | "conversation"
  | "system_policy";

export type ConstraintPriority = "hard" | "soft";

export interface SpicePreference {
  min?: number;
  max?: number;
  priority: ConstraintPriority;
  source: ConstraintSource;
  updatedAt: string;
}

export interface ExplicitRestriction {
  id: string;
  type: "exclude_dish_keyword" | "exclude_ingredient" | "exclude_cuisine" | "custom";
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

export interface ConstraintMergeInput {
  diet?: DietType;
  declaredAllergens?: string[];
  addAllergens?: string[];
  removeAllergens?: string[];
  jainRequired?: boolean;
  maxBudget?: number | null;
  maxDeliveryMinutes?: number | null;
  preferredCuisines?: string[];
  cuisinePriority?: ConstraintPriority;
  spicePreference?: {
    min?: number;
    max?: number;
    priority?: ConstraintPriority;
  } | null;
  addRestrictions?: Array<{
    type: ExplicitRestriction["type"];
    value: string;
    priority?: ConstraintPriority;
  }>;
  removeRestrictionIds?: string[];
  clearConflicts?: boolean;
  source?: ConstraintSource;
  /**
   * Must be explicitly true when a request attempts to relax a safety-critical
   * constraint (e.g., broadening diet or removing a declared allergen).
   */
  explicitSafetyOverride?: boolean;
}
