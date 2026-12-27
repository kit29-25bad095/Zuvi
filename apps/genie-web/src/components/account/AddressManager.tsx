"use client";

import React, { useCallback, useEffect, useState } from "react";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { FormField, InlineBanner, INPUT_CLASSES } from "@/components/ui/FormField";
import { EmptyState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";
import {
  createAddressSchema,
  type BffErrorPayload,
  type ZuviAddress,
} from "@/lib/schemas/account";

const CITY_PRESETS: ReadonlyArray<{ city: string; lat: number; lng: number }> = [
  { city: "Bengaluru", lat: 12.96801, lng: 77.5871 },
  { city: "Mumbai", lat: 19.05897, lng: 72.87822 },
  { city: "Delhi", lat: 28.62248, lng: 77.21457 },
  { city: "Hyderabad", lat: 17.38923, lng: 78.48036 },
  { city: "Pune", lat: 18.51159, lng: 73.87447 },
  { city: "Chennai", lat: 13.06893, lng: 80.27467 },
];

interface AddressFormState {
  label: string;
  addressLine: string;
  city: string;
  latitude: string;
  longitude: string;
  isDefault: boolean;
}

const EMPTY_FORM: AddressFormState = {
  label: "Home",
  addressLine: "",
  city: "Bengaluru",
  latitude: "12.96801",
  longitude: "77.5871",
  isDefault: false,
};

export function AddressManager() {
  const [addresses, setAddresses] = useState<ZuviAddress[]>([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);
  const [editingId, setEditingId] = useState<string | "new" | null>(null);
  const [form, setForm] = useState<AddressFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ZuviAddress | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);

  const loadAddresses = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/addresses", { cache: "no-store" });
      const data = (await response.json().catch(() => null)) as
        | { success: true; addresses: ZuviAddress[] }
        | BffErrorPayload
        | null;

      if (!response.ok || !data || !data.success) {
        setBanner({
          tone: "error",
          message: (data && !data.success ? data.message : null) || "Unable to load saved addresses.",
        });
        return;
      }
      setAddresses(data.addresses);
    } catch {
      setBanner({ tone: "error", message: "Could not reach the server to load addresses." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAddresses();
  }, [loadAddresses]);

  function openNew() {
    setEditingId("new");
    setForm({ ...EMPTY_FORM, isDefault: addresses.length === 0 });
    setFieldErrors({});
    setBanner(null);
  }

  function openEdit(address: ZuviAddress) {
    setEditingId(address.id);
    setForm({
      label: address.label,
      addressLine: address.addressLine,
      city: address.city,
      latitude: String(address.latitude),
      longitude: String(address.longitude),
      isDefault: address.isDefault,
    });
    setFieldErrors({});
    setBanner(null);
  }

  function applyCityPreset(preset: { city: string; lat: number; lng: number }) {
    setForm((prev) => ({
      ...prev,
      city: preset.city,
      latitude: String(preset.lat),
      longitude: String(preset.lng),
    }));
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setBanner(null);

    const payload = {
      label: form.label.trim() || undefined,
      addressLine: form.addressLine.trim(),
      city: form.city.trim(),
      latitude: form.latitude.trim() === "" ? Number.NaN : Number(form.latitude),
      longitude: form.longitude.trim() === "" ? Number.NaN : Number(form.longitude),
      isDefault: form.isDefault,
    };

    const parsed = createAddressSchema.safeParse(payload);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "body");
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      const isNew = editingId === "new";
      const response = await fetch(
        isNew ? "/api/addresses" : `/api/addresses/${editingId}`,
        {
          method: isNew ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        }
      );

      const data = (await response.json().catch(() => null)) as
        | { success: true; address: ZuviAddress }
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
          message: err?.message || "Unable to save this address.",
        });
        return;
      }

      setEditingId(null);
      setBanner({
        tone: "success",
        message: isNew ? "Address added." : "Address updated.",
      });
      await loadAddresses();
    } catch {
      setBanner({ tone: "error", message: "Could not reach the server. Please try again." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSetDefault(addressId: string) {
    setActionId(addressId);
    setBanner(null);
    try {
      const response = await fetch(`/api/addresses/${addressId}/default`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true }
        | BffErrorPayload
        | null;
      if (!response.ok || !data || !data.success) {
        setBanner({
          tone: "error",
          message: (data && !data.success ? data.message : null) || "Could not update default address.",
        });
        return;
      }
      setBanner({ tone: "success", message: "Default delivery address updated." });
      await loadAddresses();
    } catch {
      setBanner({ tone: "error", message: "Could not reach the server." });
    } finally {
      setActionId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleteTarget) return;
    setActionId(deleteTarget.id);
    setBanner(null);
    try {
      const response = await fetch(`/api/addresses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as
        | { success: true }
        | BffErrorPayload
        | null;
      if (!response.ok || !data || !data.success) {
        const err = data && !data.success ? data : null;
        setDeleteTarget(null);
        setBanner({
          tone: "error",
          message:
            err?.error === "ADDRESS_IN_USE"
              ? "This address is linked to an existing order and cannot be deleted. Add or select another address instead."
              : err?.message || "Could not delete this address.",
        });
        return;
      }
      setDeleteTarget(null);
      setBanner({ tone: "success", message: "Address deleted." });
      await loadAddresses();
    } catch {
      setDeleteTarget(null);
      setBanner({ tone: "error", message: "Could not reach the server." });
    } finally {
      setActionId(null);
    }
  }

  return (
    <>
      <Surface tone="card" className="p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
              Delivery
            </p>
            <h2 className="mt-1 font-display text-2xl font-medium text-ink">
              Saved addresses
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Used for distance and delivery-time estimates during order previews.
            </p>
          </div>
          {editingId === null ? (
            <Button size="sm" variant="secondary" onClick={openNew}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add address
            </Button>
          ) : null}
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

        {editingId !== null ? (
          <form
            onSubmit={handleSave}
            noValidate
            className="mt-6 space-y-4 rounded-[var(--radius-md)] border border-line-strong bg-surface/55 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-lg font-medium text-ink">
                {editingId === "new" ? "New delivery address" : "Edit address"}
              </h3>
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="text-xs font-medium text-ink-secondary hover:text-ink"
              >
                Cancel
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="addr-label" label="Label" error={fieldErrors.label}>
                <input
                  id="addr-label"
                  type="text"
                  value={form.label}
                  onChange={(e) => setForm((prev) => ({ ...prev, label: e.target.value }))}
                  placeholder="Home, Work, Studio…"
                  className={INPUT_CLASSES}
                />
              </FormField>

              <FormField id="addr-city" label="City" error={fieldErrors.city} required>
                <input
                  id="addr-city"
                  type="text"
                  value={form.city}
                  onChange={(e) => setForm((prev) => ({ ...prev, city: e.target.value }))}
                  placeholder="Bengaluru"
                  className={INPUT_CLASSES}
                />
              </FormField>
            </div>

            <FormField id="addr-line" label="Address line" error={fieldErrors.addressLine} required>
              <input
                id="addr-line"
                type="text"
                value={form.addressLine}
                onChange={(e) => setForm((prev) => ({ ...prev, addressLine: e.target.value }))}
                placeholder="Street, building, landmark"
                className={INPUT_CLASSES}
              />
            </FormField>

            <div>
              <p className="mb-1.5 text-xs text-ink-muted">
                Quick-fill city center coordinates (adjust to your exact location if needed):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CITY_PRESETS.map((preset) => (
                  <button
                    key={preset.city}
                    type="button"
                    onClick={() => applyCityPreset(preset)}
                    className="min-h-[36px] rounded-full border border-line-strong bg-card px-3 text-xs font-semibold text-ink-secondary transition-colors hover:border-coral/45 hover:bg-coral-soft hover:text-coral-deep"
                  >
                    {preset.city}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="addr-lat" label="Latitude" error={fieldErrors.latitude} required>
                <input
                  id="addr-lat"
                  type="number"
                  step="any"
                  value={form.latitude}
                  onChange={(e) => setForm((prev) => ({ ...prev, latitude: e.target.value }))}
                  className={INPUT_CLASSES}
                />
              </FormField>
              <FormField id="addr-lng" label="Longitude" error={fieldErrors.longitude} required>
                <input
                  id="addr-lng"
                  type="number"
                  step="any"
                  value={form.longitude}
                  onChange={(e) => setForm((prev) => ({ ...prev, longitude: e.target.value }))}
                  className={INPUT_CLASSES}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
                className="h-4 w-4 accent-coral-deep"
              />
              Set as default delivery address
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" size="sm" onClick={() => setEditingId(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={submitting}>
                {submitting ? "Saving…" : editingId === "new" ? "Save address" : "Update address"}
              </Button>
            </div>
          </form>
        ) : null}

        <div className="mt-6">
          {loading ? (
            <div className="space-y-3">
              <LoadingSkeleton className="h-20 w-full" />
              <LoadingSkeleton className="h-20 w-full" />
            </div>
          ) : addresses.length === 0 ? (
            <EmptyState
              icon={<MapPin className="h-5 w-5" aria-hidden="true" />}
              title="No saved addresses yet"
              description="Add a delivery address so Zuvi can evaluate distance and delivery-time limits accurately."
              action={
                <Button size="sm" onClick={openNew}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add your first address
                </Button>
              }
            />
          ) : (
            <ul className="space-y-3">
              {addresses.map((address) => (
                <li
                  key={address.id}
                  className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-line bg-ivory/70 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">{address.label}</span>
                      {address.isDefault ? <Badge variant="coral">Default</Badge> : null}
                    </div>
                    <p className="mt-1 text-sm text-ink-secondary">{address.addressLine}</p>
                    <p className="mt-0.5 text-xs text-ink-muted">
                      {address.city} · {address.latitude.toFixed(5)}, {address.longitude.toFixed(5)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!address.isDefault ? (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={actionId === address.id}
                        onClick={() => void handleSetDefault(address.id)}
                      >
                        <Star className="h-3.5 w-3.5" aria-hidden="true" />
                        Set default
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={actionId === address.id}
                      onClick={() => openEdit(address)}
                      aria-label={`Edit ${address.label}`}
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={actionId === address.id}
                      onClick={() => setDeleteTarget(address)}
                      aria-label={`Delete ${address.label}`}
                      className="text-block hover:bg-block-bg"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Surface>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Delete address?"
        description={
          deleteTarget
            ? `Remove "${deleteTarget.label}" (${deleteTarget.city}) from your account? Addresses linked to existing orders cannot be deleted.`
            : ""
        }
        confirmLabel="Delete address"
        tone="danger"
        busy={actionId !== null}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleConfirmDelete()}
      />
    </>
  );
}
