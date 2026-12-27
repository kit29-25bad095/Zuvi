"use client";

import React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, SlidersHorizontal, User } from "lucide-react";
import { useAuth } from "@/components/auth/AuthProvider";
import { AddressManager } from "./AddressManager";
import { ProfileForm } from "./ProfileForm";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState, LoadingSkeleton } from "@/components/ui/States";
import { Surface } from "@/components/ui/Surface";

export function AccountDashboard() {
  const router = useRouter();
  const { status, user, profile, updateLocalProfile, logout } = useAuth();

  if (status === "loading") {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <LoadingSkeleton className="h-10 w-64" />
        <LoadingSkeleton className="h-64 w-full" />
        <LoadingSkeleton className="h-48 w-full" />
      </div>
    );
  }

  if (status !== "authenticated" || !user || !profile) {
    return (
      <div className="mx-auto max-w-xl py-8">
        <EmptyState
          icon={<User className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your account"
          description="Manage your dietary preferences, declared allergens, default budget, and delivery addresses."
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <ButtonLink href="/login?next=/account" variant="primary" size="md">
                Sign in
              </ButtonLink>
              <ButtonLink href="/signup?next=/account" variant="secondary" size="md">
                Create account
              </ButtonLink>
            </div>
          }
        />
      </div>
    );
  }

  async function handleSignOut() {
    await logout();
    router.push("/");
  }

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="inline-flex items-center rounded-full bg-coral-soft px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-coral-deep">
            Account
          </p>
          <h1 className="mt-3 font-display text-3xl font-medium tracking-[-0.025em] text-ink sm:text-[2.5rem]">
            {profile.fullName.trim() || "Your Zuvi profile"}
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">{user.email}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ButtonLink href="/preferences" variant="secondary" size="md">
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Constraint Ledger
          </ButtonLink>
          <Button variant="ghost" size="md" onClick={() => void handleSignOut()} className="text-block hover:bg-block-bg">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      </div>

      <Surface tone="sand" className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 text-sm">
        <span className="text-ink-secondary">
          Looking for delivery-time limits, preferred cuisines, spice range, or explicit keyword exclusions?
        </span>
        <Link
          href="/preferences"
          className="font-semibold text-coral-deep underline underline-offset-4 hover:text-coral-hover"
        >
          Open Constraint Ledger →
        </Link>
      </Surface>

      <ProfileForm profile={profile} onProfileSaved={updateLocalProfile} />
      <AddressManager />
    </div>
  );
}
