"use client";

import React, { useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    setDevToken(null);
    try {
      const res = await api.post<{ message: string; dev_reset_token?: string }>(
        "/auth/forgot-password",
        { email }
      );
      setMessage(res.message);
      if (res.dev_reset_token) setDevToken(res.dev_reset_token);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" className="flex-1 mx-auto max-w-md w-full px-4 py-16">
        <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-8 space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              Account Recovery
            </p>
            <h1 className="mt-1 font-heading text-2xl font-bold text-[#F5F3EC]">
              Forgot your password?
            </h1>
            <p className="mt-1 text-sm text-[#A8B8B0]">
              Enter your email address to request a time-limited reset token.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="fp-email" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                Email address
              </label>
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
              />
            </div>
            <Button type="submit" loading={busy} className="w-full">
              Send Reset Instructions
            </Button>
          </form>

          {message && (
            <div className="rounded-xl border border-emerald-400/30 bg-emerald-950/40 p-3 text-xs text-emerald-200 space-y-2">
              <p>{message}</p>
              {devToken && (
                <div className="rounded bg-[#071411] p-2">
                  <p className="text-[11px] text-[#A8B8B0]">Development mode reset link:</p>
                  <Link
                    href={`/reset-password?token=${encodeURIComponent(devToken)}`}
                    className="font-semibold text-[#E9B86A] hover:underline break-all"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              )}
            </div>
          )}

          <div className="text-center text-xs text-[#A8B8B0]">
            <Link href="/login" className="text-[#E9B86A] hover:underline">
              Back to Sign In
            </Link>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
