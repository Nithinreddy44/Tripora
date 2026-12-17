"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { registerSchema, type RegisterInput } from "@tripora/validation";
import { useAuth } from "@/lib/auth-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { GoogleAuthButton } from "@/components/auth/GoogleAuthButton";

export default function RegisterPage() {
  const router = useRouter();
  const { register: registerUser } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    try {
      await registerUser(values.full_name, values.email, values.password);
      router.push("/dashboard");
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : "Registration failed");
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1">
        <div className="mx-auto max-w-md px-4 py-16">
          <div className="rounded-3xl border border-[#F5F3EC]/15 bg-[#102B26]/80 p-8 shadow-2xl">
            <div className="mb-6">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
                Start Exploring
              </p>
              <h1 className="mt-2 font-heading text-2xl font-bold text-[#F5F3EC]">
                Create your Tripora account
              </h1>
              <p className="mt-1 text-sm text-[#A8B8B0]">
                Save destinations, customize multi-day routes, and track your travel plans.
              </p>
            </div>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div>
                <label htmlFor="reg-name" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                  Full name
                </label>
                <input
                  id="reg-name"
                  type="text"
                  autoComplete="name"
                  {...register("full_name")}
                  aria-invalid={Boolean(errors.full_name)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
                />
                {errors.full_name && (
                  <p className="mt-1 text-xs text-red-400">{errors.full_name.message}</p>
                )}
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                  Email address
                </label>
                <input
                  id="reg-email"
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
                <label htmlFor="reg-password" className="block text-xs font-medium text-[#F5F3EC] mb-1.5">
                  Password
                </label>
                <span id="reg-pwd-hint" className="block text-[11px] text-[#A8B8B0] mb-1.5">
                  At least 10 characters with an uppercase letter and a number.
                </span>
                <input
                  id="reg-password"
                  type="password"
                  autoComplete="new-password"
                  aria-describedby="reg-pwd-hint"
                  {...register("password")}
                  aria-invalid={Boolean(errors.password)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2.5 text-sm text-[#F5F3EC]"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-red-400">{errors.password.message}</p>
                )}
              </div>

              {serverError && (
                <div role="alert" className="rounded-xl border border-red-400/40 bg-red-950/50 px-4 py-2.5 text-xs text-red-200">
                  {serverError}
                </div>
              )}

              <Button type="submit" loading={isSubmitting} className="w-full">
                Create Account
              </Button>
            </form>

            <GoogleAuthButton nextPath="/dashboard" />

            <p className="mt-6 border-t border-[#F5F3EC]/10 pt-4 text-center text-xs text-[#A8B8B0]">
              Already have an account?{" "}
              <Link href="/login" className="font-semibold text-[#E9B86A] hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
