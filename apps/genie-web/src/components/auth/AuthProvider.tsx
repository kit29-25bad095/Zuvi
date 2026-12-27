"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { ZuviProfile, ZuviUser } from "@/lib/schemas/account";

export type AuthStatus = "loading" | "authenticated" | "unauthenticated";

interface AuthContextValue {
  status: AuthStatus;
  user: ZuviUser | null;
  profile: ZuviProfile | null;
  sessionMessage: string | null;
  refreshSession: () => Promise<void>;
  applyAuthenticatedUser: (user: ZuviUser, profile: ZuviProfile | null) => void;
  updateLocalProfile: (profile: ZuviProfile) => void;
  logout: () => Promise<void>;
  clearSessionMessage: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

/**
 * Holds non-sensitive account metadata only.
 * The JWT itself stays strictly inside the HttpOnly `zuvi_session` cookie.
 */
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<ZuviUser | null>(null);
  const [profile, setProfile] = useState<ZuviProfile | null>(null);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);

  const refreshSession = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/session", {
        method: "GET",
        cache: "no-store",
      });
      if (!response.ok) {
        setStatus("unauthenticated");
        setUser(null);
        setProfile(null);
        return;
      }
      const data = (await response.json()) as {
        authenticated?: boolean;
        user?: ZuviUser | null;
        profile?: ZuviProfile | null;
        reason?: string;
      };
      if (data.authenticated && data.user) {
        setUser(data.user);
        setProfile(data.profile ?? null);
        setStatus("authenticated");
        setSessionMessage(null);
      } else {
        setUser(null);
        setProfile(null);
        setStatus("unauthenticated");
        if (data.reason) {
          setSessionMessage("Your session expired or is no longer valid. Please sign in again.");
        }
      }
    } catch {
      setUser(null);
      setProfile(null);
      setStatus("unauthenticated");
    }
  }, []);

  useEffect(() => {
    void refreshSession();
  }, [refreshSession]);

  const applyAuthenticatedUser = useCallback(
    (nextUser: ZuviUser, nextProfile: ZuviProfile | null) => {
      setUser(nextUser);
      setProfile(nextProfile);
      setStatus("authenticated");
      setSessionMessage(null);
    },
    []
  );

  const updateLocalProfile = useCallback((nextProfile: ZuviProfile) => {
    setProfile(nextProfile);
  }, []);

  const logout = useCallback(async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }).catch(() => {});
    setUser(null);
    setProfile(null);
    setStatus("unauthenticated");
    setSessionMessage(null);
  }, []);

  const clearSessionMessage = useCallback(() => setSessionMessage(null), []);

  return (
    <AuthContext.Provider
      value={{
        status,
        user,
        profile,
        sessionMessage,
        refreshSession,
        applyAuthenticatedUser,
        updateLocalProfile,
        logout,
        clearSessionMessage,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within AuthProvider.");
  }
  return ctx;
}
