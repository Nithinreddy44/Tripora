"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginSchema, type LoginInput } from "@tripora/validation";
import { Shield } from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/dashboard";
  const oauthError = searchParams.get("error");
  const { login } = useAuth();
  const [serverError, setServerError] = useState<string | null>(() =>
    oauthError ? `Google sign-in could not complete (${oauthError.replace(/_/g, " ")}).` : null
  );
  const [showTotp, setShowTotp] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    try {
      const user = await login(values.email, values.password, values.totp_code);
      if (nextPath.startsWith("/admin") || user.roles.includes("super_admin")) {
        router.push(nextPath.startsWith("/admin") ? nextPath : "/dashboard");
      } else {
        router.push(nextPath);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Sign in failed";
      if (msg.toLowerCase().includes("2fa")) {
        setShowTotp(true);
      }
      setServerError(msg);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-8 shadow-2xl">
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
            Welcome Back
          </p>
          <h1 className="mt-2 font-heading text-2xl font-bold text-[#F5F3EC]">
            Sign in to Tripora
          </h1>
          <p className="mt-1 text-sm text-[#A8B8B0]">
            Access your saved itineraries, destinations, and AI travel companion.
          </p>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div>
            <label htmlFor="login-email" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              {...register("email")}
              aria-invalid={Boolean(errors.email)}
              className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-red-400">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              {...register("password")}
              aria-invalid={Boolean(errors.password)}
              className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-red-400">{errors.password.message}</p>
            )}
          </div>

          {showTotp && (
            <div>
              <label htmlFor="login-totp" className="block text-xs font-medium text-[#E9B86A] mb-1.5">
                2FA Authenticator Code
              </label>
              <input
                id="login-totp"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                {...register("totp_code")}
                className="w-full rounded-xl border border-[#E9B86A]/40 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
              />
            </div>
          )}

          {serverError && (
            <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
              {serverError}
            </div>
          )}

          <div className="flex justify-end">
            <Link href="/forgot-password" className="text-xs text-[#E9B86A] hover:underline">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" loading={isSubmitting} className="w-full">
            Sign In
          </Button>
        </form>

        <GoogleAuthButton nextPath={nextPath} />

        <div className="mt-6 flex items-center justify-between border-t border-[#F5F3EC]/10 pt-4 text-xs text-[#A8B8B0]">
          <span>
            New to Tripora?{" "}
            <Link href="/register" className="font-semibold text-[#E9B86A] hover:underline">
              Create account
            </Link>
          </span>
          <button
            type="button"
            onClick={() => setShowTotp((v) => !v)}
            className="inline-flex items-center gap-1 hover:text-[#F5F3EC]"
          >
            <Shield className="h-3.5 w-3.5" aria-hidden="true" />
            2FA
          </button>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <Suspense fallback={<div className="p-12 text-center text-[#A8B8B0]">Loading...</div>}>
          <LoginFormContent />
        </Suspense>
      </main>
      <SiteFooter />
    </div>
  );
}
