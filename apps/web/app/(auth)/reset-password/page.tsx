"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";

function ResetFormInner() {
  const params = useSearchParams();
  const [token, setToken] = useState(params.get("token") || "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/auth/reset-password", { token, new_password: password });
      setDone(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not reset password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md w-full px-4 py-16">
      <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-8 space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            Security Update
          </p>
          <h1 className="mt-1 font-heading text-2xl font-bold text-[#F5F3EC]">Reset Password</h1>
        </div>

        {done ? (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-4 text-xs text-emerald-200 space-y-2">
            <p>Your password was updated and previous active sessions were revoked.</p>
            <Link href="/login" className="inline-block font-semibold text-[#E9B86A] hover:underline">
              Sign In with New Password →
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="rp-token" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                Reset Token
              </label>
              <input
                id="rp-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
              />
            </div>
            <div>
              <label htmlFor="rp-pwd" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                New Password (min 8 characters)
              </label>
              <input
                id="rp-pwd"
                type="password"
                minLength={8}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
              />
            </div>
            {error && <p className="text-xs text-red-400">{error}</p>}
            <Button type="submit" loading={busy} className="w-full">
              Update Password
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading...</div>}>
          <ResetFormInner />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
