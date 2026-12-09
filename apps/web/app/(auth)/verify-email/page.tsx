"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, MailCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";

function VerifyEmailInner() {
  const params = useSearchParams();
  const { user, refreshUser } = useAuth();
  const [token, setToken] = useState(params.get("token") || "");
  const [devToken, setDevToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [verified, setVerified] = useState(Boolean(user?.is_verified));
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequestToken = async () => {
    setBusy(true);
    setError(null);
    setMsg(null);
    try {
      const res = await api.post<{ message: string; dev_verification_token?: string }>(
        "/auth/request-verification",
        {}
      );
      setMsg(res.message);
      if (res.dev_verification_token) {
        setDevToken(res.dev_verification_token);
        setToken(res.dev_verification_token);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send verification token.");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.post("/auth/verify-email", token ? { token } : {});
      await refreshUser();
      setVerified(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Verification failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-md w-full px-4 py-16">
      <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-8 space-y-5">
        <div className="flex items-center gap-2 text-[#E9B86A]">
          <MailCheck className="h-5 w-5" aria-hidden="true" />
          <p className="text-xs font-semibold uppercase tracking-[0.18em]">Email Verification</p>
        </div>
        <h1 className="font-heading text-2xl font-bold text-[#F5F3EC]">Verify Your Account</h1>

        {verified || user?.is_verified ? (
          <div className="rounded-xl border border-emerald-400/35 bg-emerald-950/40 p-4 text-xs text-emerald-200 space-y-2">
            <p className="inline-flex items-center gap-1.5 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              Email verified cleanly.
            </p>
            <div>
              <Link href="/dashboard" className="text-[#E9B86A] font-semibold hover:underline">
                Continue to Dashboard →
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {user && (
              <div className="rounded-xl border border-[#F5F3EC]/12 bg-[#071411]/70 p-3.5 space-y-2">
                <p className="text-xs text-[#A8B8B0]">
                  Signed in as <strong className="text-[#F5F3EC]">{user.email}</strong>
                </p>
                <Button type="button" variant="secondary" loading={busy} onClick={() => void handleRequestToken()}>
                  Send Verification Token
                </Button>
                {msg && <p className="text-xs text-emerald-300">{msg}</p>}
                {devToken && (
                  <p className="text-[11px] text-[#E9B86A]">
                    Development verification token auto-filled below.
                  </p>
                )}
              </div>
            )}

            <form onSubmit={handleConfirm} className="space-y-3">
              <div>
                <label htmlFor="ve-token" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                  Verification Token
                </label>
                <input
                  id="ve-token"
                  type="text"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Paste token from email..."
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
                />
              </div>
              {error && <p className="text-xs text-red-400">{error}</p>}
              <Button type="submit" loading={busy} className="w-full">
                Confirm Email Verification
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading...</div>}>
          <VerifyEmailInner />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
