"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { UserSummary } from "@tripora/shared-types";
import { api } from "./api";

interface AuthUser extends UserSummary {
  permissions?: string[];
  totp_enabled?: boolean;
  travel_interests?: string[];
  allow_location_services?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  refreshUser: (force?: boolean) => Promise<void>;
  login: (email: string, password: string, totp_code?: string) => Promise<AuthUser>;
  register: (full_name: string, email: string, password: string) => Promise<AuthUser>;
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

  const refreshUser = useCallback(async (force = false) => {
    if (!force && !hasSessionCookie()) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const me = await api.get<AuthUser>("/users/me");
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (email: string, password: string, totp_code?: string) => {
    const res = await api.post<{ user: AuthUser }>("/auth/login", {
      email,
      password,
      totp_code: totp_code || undefined,
    });
    setUser(res.user);
    return res.user;
  };

  const register = async (full_name: string, email: string, password: string) => {
    const res = await api.post<{ user: AuthUser }>("/auth/register", {
      full_name,
      email,
      password,
    });
    setUser(res.user);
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
    <AuthContext.Provider value={{ user, loading, refreshUser, login, register, logout }}>
      {children}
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
