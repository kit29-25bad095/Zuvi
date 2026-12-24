import { randomUUID } from "node:crypto";
import type {
  ConstraintConflict,
  ConstraintLedger,
  ConstraintMergeInput,
  ConstraintSource,
  DietType,
  ExplicitRestriction,
} from "../types/constraint.types.js";
import { normalizeAllergens } from "../validators/allergen.validator.js";

/**
 * Higher number = more permissive diet.
 * Lowering restrictiveness (e.g., veg -> nonveg or jain -> veg) requires explicitSafetyOverride.
 */
const DIET_PERMISSIVENESS: Record<DietType, number> = {
  jain: 0,
  veg: 1,
  eggetarian: 2,
  nonveg: 3,
};

function normalizeStringList(values: string[] | undefined): string[] {
  if (!values || values.length === 0) return [];
  return [...new Set(values.map((v) => v.trim().toLowerCase()).filter(Boolean))];
}

export interface CreateLedgerInput {
  userId: string;
  ledgerVersion?: number;
  diet: DietType;
  declaredAllergens?: string[];
  jainRequired?: boolean;
  maxBudget?: number | null;
  maxDeliveryMinutes?: number | null;
  preferredCuisines?: string[];
  cuisinePriority?: "hard" | "soft";
  spicePreference?: {
    min?: number;
    max?: number;
    priority?: "hard" | "soft";
  } | null;
  explicitRestrictions?: Array<{
    id?: string;
    type: ExplicitRestriction["type"];
    value: string;
    priority?: "hard" | "soft";
    source?: ConstraintSource;
    createdAt?: string;
  }>;
  conflicts?: ConstraintConflict[];
  source?: ConstraintSource;
  now?: string;
  createdAt?: string;
  updatedAt?: string;
}

export function createConstraintLedger(
  input: CreateLedgerInput,
): ConstraintLedger {
  const now = input.now ?? new Date().toISOString();
  const source: ConstraintSource = input.source ?? "profile";

  return {
    version: 1,
    ledgerVersion: input.ledgerVersion ?? 1,
    userId: input.userId,
    diet: input.diet,
    dietSource: source,
    declaredAllergens: normalizeAllergens(input.declaredAllergens),
    allergensSource: source,
    jainRequired: input.diet === "jain" || input.jainRequired === true,
    maxBudget:
      typeof input.maxBudget === "number" && Number.isFinite(input.maxBudget) && input.maxBudget > 0
        ? input.maxBudget
        : null,
    maxBudgetSource: input.maxBudget ? source : null,
    maxDeliveryMinutes:
      typeof input.maxDeliveryMinutes === "number" &&
      Number.isFinite(input.maxDeliveryMinutes) &&
      input.maxDeliveryMinutes > 0
        ? input.maxDeliveryMinutes
        : null,
    maxDeliverySource: input.maxDeliveryMinutes ? source : null,
    preferredCuisines: normalizeStringList(input.preferredCuisines),
    cuisinePriority: input.cuisinePriority ?? "soft",
    spicePreference: input.spicePreference
      ? {
          ...(input.spicePreference.min !== undefined
            ? { min: input.spicePreference.min }
            : {}),
          ...(input.spicePreference.max !== undefined
            ? { max: input.spicePreference.max }
            : {}),
          priority: input.spicePreference.priority ?? "soft",
          source,
          updatedAt: now,
        }
      : null,
    explicitRestrictions: (input.explicitRestrictions ?? []).map((r) => ({
      id: r.id ?? `rst_${randomUUID().slice(0, 8)}`,
      type: r.type,
      value: r.value.trim(),
      priority: r.priority ?? "hard",
      source: r.source ?? source,
      createdAt: r.createdAt ?? now,
    })),
    conflicts: input.conflicts ? [...input.conflicts] : [],
    createdAt: input.createdAt ?? now,
    updatedAt: input.updatedAt ?? now,
  };
}

/**
 * Merges new conversational or explicit constraints into an existing ledger.
 * Safety-critical constraints (diet restrictiveness, declared allergens, jainRequired)
 * are NEVER silently weakened or removed. Any weakening attempt without
 * explicitSafetyOverride === true is preserved and recorded in ledger.conflicts.
 */
export function mergeConstraintLedger(
  existing: ConstraintLedger,
  update: ConstraintMergeInput,
  now: string = new Date().toISOString(),
): ConstraintLedger {
  const source: ConstraintSource = update.source ?? "conversation";
  const allowRelax = update.explicitSafetyOverride === true;
  const conflicts: ConstraintConflict[] = [...existing.conflicts];

  // 1. Diet (preserve stricter diet unless explicitly overridden)
  let nextDiet = existing.diet;
  let nextDietSource = existing.dietSource;
  if (update.diet !== undefined && update.diet !== existing.diet) {
    const isRelaxing =
      DIET_PERMISSIVENESS[update.diet] > DIET_PERMISSIVENESS[existing.diet];
    if (isRelaxing && !allowRelax) {
      conflicts.push({
        field: "diet",
        existingValue: existing.diet,
        requestedValue: update.diet,
        reason: `Refused to relax diet from '${existing.diet}' to '${update.diet}' without explicit safety override.`,
        resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
      });
    } else {
      nextDiet = update.diet;
      nextDietSource = source;
    }
  }

  // 2. Jain requirement (never silently drop)
  let nextJainRequired = existing.jainRequired || nextDiet === "jain";
  if (update.jainRequired === true) {
    nextJainRequired = true;
  } else if (update.jainRequired === false && existing.jainRequired) {
    if (!allowRelax) {
      conflicts.push({
        field: "jainRequired",
        existingValue: true,
        requestedValue: false,
        reason:
          "Refused to remove Jain dietary requirement without explicit safety override.",
        resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
      });
    } else if (nextDiet !== "jain") {
      nextJainRequired = false;
    }
  }

  // 3. Declared allergens (union on merge; removing requires explicit override)
  const existingAllergens = new Set(normalizeAllergens(existing.declaredAllergens));
  let nextAllergensSource = existing.allergensSource;

  if (update.declaredAllergens !== undefined) {
    const requested = normalizeAllergens(update.declaredAllergens);
    const requestedSet = new Set(requested);
    const dropped = [...existingAllergens].filter((a) => !requestedSet.has(a));

    if (dropped.length > 0 && !allowRelax) {
      conflicts.push({
        field: "declaredAllergens",
        existingValue: [...existingAllergens],
        requestedValue: requested,
        reason: `Refused to remove declared allergen(s) [${dropped.join(", ")}] without explicit safety override.`,
        resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
      });
      for (const a of requested) {
        existingAllergens.add(a);
      }
    } else {
      existingAllergens.clear();
      for (const a of requested) {
        existingAllergens.add(a);
      }
    }
    nextAllergensSource = source;
  }

  if (update.addAllergens && update.addAllergens.length > 0) {
    for (const a of normalizeAllergens(update.addAllergens)) {
      existingAllergens.add(a);
    }
    nextAllergensSource = source;
  }

  if (update.removeAllergens && update.removeAllergens.length > 0) {
    const toRemove = normalizeAllergens(update.removeAllergens);
    const activeToRemove = toRemove.filter((a) => existingAllergens.has(a));
    if (activeToRemove.length > 0 && !allowRelax) {
      conflicts.push({
        field: "declaredAllergens",
        existingValue: [...existingAllergens],
        requestedValue: `remove:${activeToRemove.join(",")}`,
        reason: `Refused to remove declared allergen(s) [${activeToRemove.join(", ")}] without explicit safety override.`,
        resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
      });
    } else {
      for (const a of toRemove) {
        existingAllergens.delete(a);
      }
      nextAllergensSource = source;
    }
  }

  // 4. Budget
  let nextMaxBudget = existing.maxBudget;
  let nextMaxBudgetSource = existing.maxBudgetSource;
  if (update.maxBudget !== undefined) {
    nextMaxBudget = update.maxBudget;
    nextMaxBudgetSource = update.maxBudget === null ? null : source;
  }

  // 5. Max delivery ETA
  let nextMaxDelivery = existing.maxDeliveryMinutes;
  let nextMaxDeliverySource = existing.maxDeliverySource;
  if (update.maxDeliveryMinutes !== undefined) {
    nextMaxDelivery = update.maxDeliveryMinutes;
    nextMaxDeliverySource = update.maxDeliveryMinutes === null ? null : source;
  }

  // 6. Preferred cuisines
  const nextCuisines =
    update.preferredCuisines !== undefined
      ? normalizeStringList(update.preferredCuisines)
      : [...existing.preferredCuisines];
  const nextCuisinePriority =
    update.cuisinePriority ?? existing.cuisinePriority;

  // 7. Spice preference (detect invalid min > max)
  let nextSpice = existing.spicePreference;
  if (update.spicePreference !== undefined) {
    if (update.spicePreference === null) {
      nextSpice = null;
    } else {
      const min = update.spicePreference.min;
      const max = update.spicePreference.max;
      if (min !== undefined && max !== undefined && min > max) {
        conflicts.push({
          field: "spicePreference",
          existingValue: existing.spicePreference,
          requestedValue: update.spicePreference,
          reason: `Invalid spice range (min ${min} > max ${max}); kept previous preference.`,
          resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
        });
      } else {
        nextSpice = {
          ...(min !== undefined ? { min } : {}),
          ...(max !== undefined ? { max } : {}),
          priority: update.spicePreference.priority ?? "soft",
          source,
          updatedAt: now,
        };
      }
    }
  }

  // 8. Explicit restrictions (append unique entries; removing hard restriction requires explicitSafetyOverride)
  let nextRestrictions: ExplicitRestriction[] = [...existing.explicitRestrictions];
  if (update.addRestrictions && update.addRestrictions.length > 0) {
    for (const r of update.addRestrictions) {
      const normalizedVal = r.value.trim();
      if (!normalizedVal) continue;
      const alreadyExists = nextRestrictions.some(
        (cur) =>
          cur.type === r.type &&
          cur.value.toLowerCase() === normalizedVal.toLowerCase(),
      );
      if (!alreadyExists) {
        nextRestrictions.push({
          id: `rst_${randomUUID().slice(0, 8)}`,
          type: r.type,
          value: normalizedVal,
          priority: r.priority ?? "hard",
          source,
          createdAt: now,
        });
      }
    }
  }

  if (update.removeRestrictionIds && update.removeRestrictionIds.length > 0) {
    const removeSet = new Set(update.removeRestrictionIds);
    nextRestrictions = nextRestrictions.filter((r) => {
      if (!removeSet.has(r.id)) return true;
      if (r.priority === "hard" && !allowRelax) {
        conflicts.push({
          field: "explicitRestrictions",
          existingValue: r,
          requestedValue: `remove:${r.id}`,
          reason: `Refused to remove hard restriction '${r.value}' (${r.id}) without explicit safety override.`,
          resolution: "KEPT_EXISTING_SAFETY_CONSTRAINT",
        });
        return true;
      }
      return false;
    });
  }

  const finalConflicts = update.clearConflicts === true ? [] : conflicts;

  return {
    version: 1,
    ledgerVersion: existing.ledgerVersion ?? 1,
    userId: existing.userId,
    diet: nextDiet,
    dietSource: nextDietSource,
    declaredAllergens: [...existingAllergens],
    allergensSource: nextAllergensSource,
    jainRequired: nextJainRequired,
    maxBudget: nextMaxBudget,
    maxBudgetSource: nextMaxBudgetSource,
    maxDeliveryMinutes: nextMaxDelivery,
    maxDeliverySource: nextMaxDeliverySource,
    preferredCuisines: nextCuisines,
    cuisinePriority: nextCuisinePriority,
    spicePreference: nextSpice,
    explicitRestrictions: nextRestrictions,
    conflicts: finalConflicts,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}
