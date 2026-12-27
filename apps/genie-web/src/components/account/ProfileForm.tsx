"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, Plus, Save, X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField, InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { Surface } from "@/components/ui/Surface";
import {
  allergenEntrySchema,
  DIET_OPTIONS,
  getRemovedAllergens,
  isDietRelaxation,
  updateProfileSchema,
  type BffErrorPayload,
  type DietType,
  type ZuviProfile,
} from "@/lib/schemas/account";

interface ProfileFormProps {
  profile: ZuviProfile;
  onProfileSaved: (updated: ZuviProfile) => void;
}

export function ProfileForm({ profile, onProfileSaved }: ProfileFormProps) {
  const [fullName, setFullName] = useState(profile.fullName);
  const [diet, setDiet] = useState<DietType>(profile.diet);
  const [allergens, setAllergens] = useState<string[]>(profile.allergens);
  const [allergenInput, setAllergenInput] = useState("");
  const [budgetInput, setBudgetInput] = useState(
    profile.defaultBudget !== null ? String(profile.defaultBudget) : ""
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [pendingPayload, setPendingPayload] = useState<{
    fullName: string;
    diet: DietType;
    allergens: string[];
    defaultBudget: number | null;
    relaxedDiet: boolean;
    removedAllergens: string[];
  } | null>(null);

  useEffect(() => {
    setFullName(profile.fullName);
    setDiet(profile.diet);
    setAllergens(profile.allergens);
    setBudgetInput(profile.defaultBudget !== null ? String(profile.defaultBudget) : "");
  }, [profile]);

  function handleAddAllergen() {
    const parsed = allergenEntrySchema.safeParse(allergenInput);
    if (!parsed.success) {
      setFieldErrors((prev) => ({
        ...prev,
        allergens: parsed.error.issues[0]?.message ?? "Invalid allergen entry.",
      }));
      return;
    }
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next.allergens;
      return next;
    });
    if (!allergens.includes(parsed.data)) {
      if (allergens.length >= 25) {
        setFieldErrors((prev) => ({ ...prev, allergens: "Up to 25 allergens allowed." }));
        return;
      }
      setAllergens((prev) => [...prev, parsed.data]);
    }
    setAllergenInput("");
  }

  async function persistProfile(payload: {
    fullName: string;
    diet: DietType;
    allergens: string[];
    defaultBudget: number | null;
  }) {
    setSaving(true);
    setBanner(null);
    setFieldErrors({});

    try {
      const response = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | { success: true; profile: ZuviProfile }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        if (err?.details) {
          const nextErrors: Record<string, string> = {};
          for (const d of err.details) nextErrors[d.field] = d.message;
          setFieldErrors(nextErrors);
        }
        setBanner({
          tone: "error",
          message: err?.message || "Failed to update your profile.",
        });
        return;
      }

      onProfileSaved(data.profile);
      setPendingPayload(null);
      setBanner({
        tone: "success",
        message: "Profile safety settings saved.",
      });
    } catch {
      setBanner({
        tone: "error",
        message: "Could not reach the server. Please try again.",
      });
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBanner(null);
    setFieldErrors({});

    const budgetTrimmed = budgetInput.trim();
    const defaultBudget =
      budgetTrimmed.length === 0 ? null : Number(budgetTrimmed);

    const candidate = {
      fullName: fullName.trim(),
      diet,
      allergens,
      defaultBudget: Number.isNaN(defaultBudget) ? -1 : defaultBudget,
    };

    const parsed = updateProfileSchema.safeParse(candidate);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "body");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    const relaxedDiet = isDietRelaxation(profile.diet, diet);
    const removedAllergens = getRemovedAllergens(profile.allergens, allergens);

    if (relaxedDiet || removedAllergens.length > 0) {
      setPendingPayload({
        fullName: candidate.fullName,
        diet,
        allergens,
        defaultBudget: parsed.data.defaultBudget ?? null,
        relaxedDiet,
        removedAllergens,
      });
      return;
    }

    void persistProfile({
      fullName: candidate.fullName,
      diet,
      allergens,
      defaultBudget: parsed.data.defaultBudget ?? null,
    });
  }

  return (
    <>
      <Surface tone="card" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
              Profile Safety Settings
            </p>
            <h2 className="mt-1 font-display text-2xl font-medium text-ink">
              Dietary preferences &amp; budget
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Stored on your profile via <code className="rounded bg-surface px-1.5 py-0.5 text-xs">/api/profile</code> and applied during every assurance check.
            </p>
          </div>
        </div>

        <div className="mt-4 rounded-[var(--radius-md)] border border-uncertain-border bg-uncertain-bg/80 px-4 py-3 text-xs leading-relaxed text-ink">
          <span className="inline-flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-saffron-ink" aria-hidden="true" />
            <span>
              Relaxing your diet or removing a declared allergen always asks for explicit confirmation. Missing allergen metadata on a dish is never treated as proof of safety.
            </span>
          </span>
        </div>

        {banner ? (
          <div className="mt-5">
            <InlineBanner
              tone={banner.tone}
              message={banner.message}
              onDismiss={() => setBanner(null)}
            />
          </div>
        ) : null}

        <form onSubmit={handleSubmit} noValidate className="mt-6 space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="profile-name" label="Full name" error={fieldErrors.fullName}>
              <input
                id="profile-name"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Your name"
                className={INPUT_CLASSES}
              />
            </FormField>

            <FormField
              id="profile-budget"
              label="Default budget (₹)"
              error={fieldErrors.defaultBudget}
              hint="Leave blank for no default budget limit."
            >
              <input
                id="profile-budget"
                type="number"
                min={1}
                step={1}
                value={budgetInput}
                onChange={(e) => setBudgetInput(e.target.value)}
                placeholder="500"
                className={INPUT_CLASSES}
              />
            </FormField>
          </div>

          <FormField id="profile-diet" label="Dietary preference" error={fieldErrors.diet}>
            <select
              id="profile-diet"
              value={diet}
              onChange={(e) => setDiet(e.target.value as DietType)}
              className={INPUT_CLASSES}
            >
              {DIET_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label} — {opt.description}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="profile-allergens"
            label="Declared allergens"
            error={fieldErrors.allergens}
            hint="Lowercase letters and underscores only (e.g., peanut, dairy, tree_nuts)."
          >
            <div className="flex gap-2">
              <input
                id="profile-allergens"
                type="text"
                value={allergenInput}
                onChange={(e) => setAllergenInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddAllergen();
                  }
                }}
                placeholder="Add allergen (e.g., peanut)"
                className={INPUT_CLASSES}
              />
              <Button type="button" variant="secondary" size="md" onClick={handleAddAllergen}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add
              </Button>
            </div>
            {allergens.length > 0 ? (
              <ul className="mt-2.5 flex flex-wrap gap-2" aria-label="Declared allergens">
                {allergens.map((item) => (
                  <li
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-uncertain-border bg-uncertain-bg px-3 py-1 text-xs font-semibold text-saffron-ink"
                  >
                    <span>{item}</span>
                    <button
                      type="button"
                      onClick={() => setAllergens((prev) => prev.filter((a) => a !== item))}
                      aria-label={`Remove allergen ${item}`}
                      className="rounded-full p-0.5 hover:bg-card/80"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-ink-muted">No allergens currently declared.</p>
            )}
          </FormField>

          <div className="flex justify-end pt-1">
            <Button type="submit" disabled={saving}>
              <Save className="h-4 w-4" aria-hidden="true" />
              {saving ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </form>
      </Surface>

      <ConfirmDialog
        open={pendingPayload !== null}
        title="Confirm safety restriction relaxation"
        description="You are loosening an existing safety setting on your profile. Review the changes carefully before continuing."
        confirmLabel="Confirm & save changes"
        tone="warning"
        busy={saving}
        requireCheckboxLabel="I intentionally want to relax these dietary/allergen safety settings."
        onCancel={() => setPendingPayload(null)}
        onConfirm={() => {
          if (!pendingPayload) return;
          void persistProfile({
            fullName: pendingPayload.fullName,
            diet: pendingPayload.diet,
            allergens: pendingPayload.allergens,
            defaultBudget: pendingPayload.defaultBudget,
          });
        }}
      >
        {pendingPayload ? (
          <ul className="space-y-1.5 rounded-[var(--radius-sm)] border border-line bg-surface/65 p-3 text-xs text-ink">
            {pendingPayload.relaxedDiet ? (
              <li>
                <strong>Diet change:</strong> {profile.diet} → {pendingPayload.diet}
              </li>
            ) : null}
            {pendingPayload.removedAllergens.length > 0 ? (
              <li>
                <strong>Removing allergens:</strong> {pendingPayload.removedAllergens.join(", ")}
              </li>
            ) : null}
          </ul>
        ) : null}
      </ConfirmDialog>
    </>
  );
}
