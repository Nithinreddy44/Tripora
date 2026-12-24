"use client";

import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { UserSummary } from "@tripora/shared-types";
import { api } from "./api";
import { AuthModal } from "@/components/auth/AuthModal";

interface AuthUser extends UserSummary {
  permissions?: string[];
  totp_enabled?: boolean;
  travel_interests?: string[];
  allow_location_services?: boolean;
}

type AuthModalMode = "login" | "register" | "forgot";

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  authModalSubtitle: string | null;
  openAuthModal: (
    mode?: AuthModalMode,
    options?: { subtitle?: string; onSuccess?: () => void | Promise<void> }
  ) => void;
  closeAuthModal: () => void;
  refreshUser: (force?: boolean) => Promise<void>;
  login: (email: string, password: string, totp_code?: string) => Promise<AuthUser>;
  register: (
    full_name: string,
    email: string,
    password: string,
    extra?: { country?: string; terms_accepted?: boolean }
  ) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function hasSessionCookie(): boolean {
  if (typeof document === "undefined") return false;
  return /(^|;\s*)tripora_csrf=/.test(document.cookie);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>("login");
  const [authModalSubtitle, setAuthModalSubtitle] = useState<string | null>(null);
  const pendingActionRef = useRef<(() => void | Promise<void>) | null>(null);

  const openAuthModal = useCallback(
    (
      mode: AuthModalMode = "login",
      options?: { subtitle?: string; onSuccess?: () => void | Promise<void> }
    ) => {
      setAuthModalMode(mode);
      setAuthModalSubtitle(options?.subtitle ?? null);
      pendingActionRef.current = options?.onSuccess ?? null;
      setAuthModalOpen(true);
    },
    []
  );

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthModalSubtitle(null);
    pendingActionRef.current = null;
  }, []);

  const refreshUser = useCallback(async (force = false) => {
    if (!force && !hasSessionCookie()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      let session = await api.get<{ authenticated: boolean; user: AuthUser | null }>(
        "/auth/session"
      );
      if ((!session.authenticated || !session.user) && hasSessionCookie()) {
        try {
          await api.post("/auth/refresh");
          session = await api.get<{ authenticated: boolean; user: AuthUser | null }>(
            "/auth/session"
          );
        } catch {
          // Refresh token missing, expired, or revoked
        }
      }
      if (session.authenticated && session.user) {
        setUser(session.user);
      } else {
        setUser(null);
      }
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const runPendingAction = async () => {
    const action = pendingActionRef.current;
    pendingActionRef.current = null;
    setAuthModalOpen(false);
    setAuthModalSubtitle(null);
    if (action) {
      await action();
    }
  };

  const login = async (email: string, password: string, totp_code?: string) => {
    const res = await api.post<{ user: AuthUser }>("/auth/login", {
      email,
      password,
      totp_code: totp_code || undefined,
    });
    setUser(res.user);
    await runPendingAction();
    return res.user;
  };

  const register = async (
    full_name: string,
    email: string,
    password: string,
    extra?: { country?: string; terms_accepted?: boolean }
  ) => {
    const res = await api.post<{ user: AuthUser }>("/auth/register", {
      full_name,
      email,
      password,
      country: extra?.country,
      terms_accepted: extra?.terms_accepted ?? true,
    });
    setUser(res.user);
    await runPendingAction();
    return res.user;
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        authModalOpen,
        authModalMode,
        authModalSubtitle,
        openAuthModal,
        closeAuthModal,
        refreshUser,
        login,
        register,
        logout,
      }}
    >
      {children}
      <AuthModal />
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
