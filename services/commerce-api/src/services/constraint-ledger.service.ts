import {
  db,
  eq,
  sql,
  userConstraintLedgers,
} from "@zuvi/database";
import {
  createConstraintLedger,
  mergeConstraintLedger,
  type ConstraintConflict,
  type ConstraintLedger,
  type ConstraintMergeInput,
  type ExplicitRestriction,
  type SpicePreference,
} from "@zuvi/order-assurance";
import { AppError } from "../utils/errors.js";
import { getUserProfileForSafety } from "./cart.service.js";

function parseSpicePreference(
  raw: Record<string, unknown> | null,
): { min?: number; max?: number; priority?: "hard" | "soft" } | null {
  if (!raw || typeof raw !== "object") return null;
  const sp = raw as Partial<SpicePreference>;
  const result: { min?: number; max?: number; priority?: "hard" | "soft" } = {};
  if (typeof sp.min === "number" && Number.isFinite(sp.min)) result.min = sp.min;
  if (typeof sp.max === "number" && Number.isFinite(sp.max)) result.max = sp.max;
  if (sp.priority === "hard" || sp.priority === "soft") {
    result.priority = sp.priority;
  }
  return result;
}

function parseRestrictions(
  raw: Array<Record<string, unknown>>,
): ExplicitRestriction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item) => item as unknown as ExplicitRestriction)
    .filter(
      (item) =>
        typeof item.id === "string" &&
        typeof item.type === "string" &&
        typeof item.value === "string",
    );
}

function parseConflicts(
  raw: Array<Record<string, unknown>>,
): ConstraintConflict[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item) => item && typeof item === "object")
    .map((item) => item as unknown as ConstraintConflict)
    .filter(
      (item) => typeof item.field === "string" && typeof item.reason === "string",
    );
}

async function getOrCreateLedgerRow(userId: string) {
  const [existing] = await db
    .select()
    .from(userConstraintLedgers)
    .where(eq(userConstraintLedgers.userId, userId))
    .limit(1);

  if (existing) {
    return existing;
  }

  // Concurrency-safe default creation guarded by UNIQUE(user_id).
  const inserted = await db
    .insert(userConstraintLedgers)
    .values({
      userId,
      version: 1,
      preferredCuisines: [],
      cuisinePriority: "soft",
      explicitRestrictions: [],
      conflicts: [],
    })
    .onConflictDoNothing()
    .returning();

  if (inserted.length > 0) {
    return inserted[0];
  }

  const [winner] = await db
    .select()
    .from(userConstraintLedgers)
    .where(eq(userConstraintLedgers.userId, userId))
    .limit(1);

  if (!winner) {
    throw new AppError(
      "LEDGER_STATE_CONFLICT",
      409,
      "Could not initialize constraint ledger due to a concurrent change.",
    );
  }

  return winner;
}

function composeLedger(
  userId: string,
  profile: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens: string[];
    defaultBudget: number | null;
  },
  row: typeof userConstraintLedgers.$inferSelect,
): ConstraintLedger {
  const cuisinePriority: "hard" | "soft" =
    row.cuisinePriority === "hard" ? "hard" : "soft";

  return createConstraintLedger({
    userId,
    ledgerVersion: row.version,
    diet: profile.diet,
    declaredAllergens: profile.allergens,
    jainRequired: profile.diet === "jain",
    maxBudget: profile.defaultBudget,
    maxDeliveryMinutes: row.maxDeliveryMinutes,
    preferredCuisines: row.preferredCuisines,
    cuisinePriority,
    spicePreference: parseSpicePreference(row.spicePreference),
    explicitRestrictions: parseRestrictions(row.explicitRestrictions),
    conflicts: parseConflicts(row.conflicts),
    source: "profile",
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  });
}

export async function getOrCreatePersistentLedger(
  userId: string,
): Promise<ConstraintLedger> {
  const [profile, row] = await Promise.all([
    getUserProfileForSafety(userId),
    getOrCreateLedgerRow(userId),
  ]);

  return composeLedger(userId, profile, row);
}

export async function updatePersistentLedger(
  userId: string,
  update: ConstraintMergeInput,
  options: { expectedVersion?: number } = {},
): Promise<{
  ledger: ConstraintLedger;
  previousVersion: number;
  version: number;
  conflictsAdded: ConstraintConflict[];
}> {
  const [profile, currentRow] = await Promise.all([
    getUserProfileForSafety(userId),
    getOrCreateLedgerRow(userId),
  ]);

  if (
    options.expectedVersion !== undefined &&
    currentRow.version !== options.expectedVersion
  ) {
    throw new AppError(
      "LEDGER_VERSION_CONFLICT",
      409,
      `Constraint ledger version mismatch (expected ${options.expectedVersion}, current ${currentRow.version}). Reload and retry.`,
    );
  }

  const currentLedger = composeLedger(userId, profile, currentRow);
  const existingConflictCount = currentLedger.conflicts.length;

  const merged = mergeConstraintLedger(currentLedger, {
    ...update,
    source: update.source ?? "user_explicit",
  });
  const conflictsAdded = merged.conflicts.slice(existingConflictCount);

  const preferredCuisinesSql =
    merged.preferredCuisines.length === 0
      ? sql`ARRAY[]::text[]`
      : sql`ARRAY[${sql.join(
          merged.preferredCuisines.map((c) => sql`${c}`),
          sql`, `,
        )}]::text[]`;

  const spicePreferenceSql =
    merged.spicePreference === null
      ? sql`NULL::jsonb`
      : sql`${JSON.stringify(merged.spicePreference)}::jsonb`;

  const explicitRestrictionsSql = sql`${JSON.stringify(merged.explicitRestrictions)}::jsonb`;
  const conflictsSql = sql`${JSON.stringify(merged.conflicts)}::jsonb`;

  // Single atomic PostgreSQL writable CTE:
  // order_previews and assurance_passports are invalidated ONLY when the
  // optimistic-lock UPDATE on user_constraint_ledgers actually matches a row.
  const cteResult = await db.execute(sql`
    WITH updated AS (
      UPDATE user_constraint_ledgers
      SET
        version = version + 1,
        max_delivery_minutes = ${merged.maxDeliveryMinutes},
        preferred_cuisines = ${preferredCuisinesSql},
        cuisine_priority = ${merged.cuisinePriority},
        spice_preference = ${spicePreferenceSql},
        explicit_restrictions = ${explicitRestrictionsSql},
        conflicts = ${conflictsSql},
        updated_at = NOW()
      WHERE user_id = ${userId}::uuid
        AND version = ${currentRow.version}
      RETURNING
        id,
        user_id,
        version,
        max_delivery_minutes,
        preferred_cuisines,
        cuisine_priority,
        spice_preference,
        explicit_restrictions,
        conflicts,
        created_at,
        updated_at
    ),
    inv_previews AS (
      UPDATE order_previews
      SET status = 'invalidated'
      WHERE user_id IN (SELECT user_id FROM updated)
        AND status IN ('pending', 'confirmed')
    ),
    inv_passports AS (
      UPDATE assurance_passports
      SET validity_status = 'invalidated'
      WHERE user_id IN (SELECT user_id FROM updated)
        AND validity_status = 'active'
    )
    SELECT * FROM updated
  `);

  if (cteResult.rows.length === 0) {
    throw new AppError(
      "LEDGER_VERSION_CONFLICT",
      409,
      "Constraint ledger was updated concurrently. Reload and retry.",
    );
  }

  const rawUpdated = cteResult.rows[0] as {
    id: string;
    user_id: string;
    version: number;
    max_delivery_minutes: number | null;
    preferred_cuisines: string[];
    cuisine_priority: string;
    spice_preference: Record<string, unknown> | null;
    explicit_restrictions: Array<Record<string, unknown>>;
    conflicts: Array<Record<string, unknown>>;
    created_at: string | Date;
    updated_at: string | Date;
  };

  const updatedRow: typeof userConstraintLedgers.$inferSelect = {
    id: rawUpdated.id,
    userId: rawUpdated.user_id,
    version: Number(rawUpdated.version),
    maxDeliveryMinutes:
      rawUpdated.max_delivery_minutes === null
        ? null
        : Number(rawUpdated.max_delivery_minutes),
    preferredCuisines: Array.isArray(rawUpdated.preferred_cuisines)
      ? rawUpdated.preferred_cuisines
      : [],
    cuisinePriority: rawUpdated.cuisine_priority,
    spicePreference: rawUpdated.spice_preference,
    explicitRestrictions: Array.isArray(rawUpdated.explicit_restrictions)
      ? rawUpdated.explicit_restrictions
      : [],
    conflicts: Array.isArray(rawUpdated.conflicts) ? rawUpdated.conflicts : [],
    createdAt: new Date(rawUpdated.created_at),
    updatedAt: new Date(rawUpdated.updated_at),
  };

  return {
    ledger: composeLedger(userId, profile, updatedRow),
    previousVersion: currentRow.version,
    version: updatedRow.version,
    conflictsAdded,
  };
}

export async function addLedgerRestriction(
  userId: string,
  restriction: {
    type: ExplicitRestriction["type"];
    value: string;
    priority?: "hard" | "soft";
  },
  options: { expectedVersion?: number } = {},
) {
  return updatePersistentLedger(
    userId,
    {
      addRestrictions: [restriction],
      source: "user_explicit",
    },
    options,
  );
}

export async function removeLedgerRestriction(
  userId: string,
  restrictionId: string,
  options: { expectedVersion?: number; explicitSafetyOverride?: boolean } = {},
) {
  const current = await getOrCreatePersistentLedger(userId);
  const target = current.explicitRestrictions.find((r) => r.id === restrictionId);

  if (!target) {
    throw new AppError(
      "RESTRICTION_NOT_FOUND",
      404,
      `Restriction '${restrictionId}' not found.`,
    );
  }

  if (target.priority === "hard" && options.explicitSafetyOverride !== true) {
    // Persist the conflict entry and reject removing hard restriction without override.
    const result = await updatePersistentLedger(
      userId,
      {
        removeRestrictionIds: [restrictionId],
        explicitSafetyOverride: false,
        source: "user_explicit",
      },
      { expectedVersion: options.expectedVersion },
    );
    throw new AppError(
      "HARD_CONSTRAINT_PROTECTED",
      409,
      `Hard restriction '${target.value}' (${target.id}) is protected (ledger v${result.version}). Provide explicitSafetyOverride=true to remove it.`,
    );
  }

  return updatePersistentLedger(
    userId,
    {
      removeRestrictionIds: [restrictionId],
      explicitSafetyOverride: options.explicitSafetyOverride === true,
      source: "user_explicit",
    },
    { expectedVersion: options.expectedVersion },
  );
}

export async function resolveLedgerConflicts(
  userId: string,
  options: { expectedVersion?: number } = {},
) {
  return updatePersistentLedger(
    userId,
    {
      clearConflicts: true,
      source: "user_explicit",
    },
    options,
  );
}
