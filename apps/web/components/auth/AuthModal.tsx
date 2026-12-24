"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { TriporaLogo } from "@/components/brand/TriporaLogo";

const POPULAR_COUNTRIES = [
  "India",
  "United States",
  "United Kingdom",
  "Singapore",
  "United Arab Emirates",
  "Japan",
  "Australia",
  "Canada",
  "Germany",
  "France",
  "Other",
];

export function AuthModal() {
  const {
    user,
    authModalOpen,
    authModalMode,
    authModalSubtitle,
    closeAuthModal,
    openAuthModal,
    login,
    register,
  } = useAuth();

  const [mode, setMode] = useState<"login" | "register" | "forgot">(authModalMode);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [country, setCountry] = useState("India");
  const [rememberMe, setRememberMe] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);

  // Subtle one-time welcome banner for first-time unauthenticated visitors
  const [showWelcomeToast, setShowWelcomeToast] = useState(false);

  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMode(authModalMode);
    setError(null);
    setSuccessMsg(null);
  }, [authModalMode, authModalOpen]);

  useEffect(() => {
    if (!authModalOpen) return;
    void api
      .get<{ enabled: boolean }>("/auth/google/status")
      .then((res) => setGoogleEnabled(Boolean(res.enabled)))
      .catch(() => setGoogleEnabled(false));

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAuthModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (user || authModalOpen) {
      setShowWelcomeToast(false);
      return;
    }
    try {
      if (localStorage.getItem("tripora_welcome_dismissed") === "1") return;
    } catch {
      return;
    }
    const timer = window.setTimeout(() => {
      setShowWelcomeToast(true);
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [user, authModalOpen]);

  const dismissWelcome = () => {
    setShowWelcomeToast(false);
    try {
      localStorage.setItem("tripora_welcome_dismissed", "1");
    } catch {}
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!email.trim() || !password) {
      setError("Please enter both your email address and password.");
      return;
    }
    setBusy(true);
    try {
      await login(email.trim(), password);
      if (rememberMe) {
        try {
          localStorage.setItem("tripora_last_email", email.trim());
        } catch {}
      }
      setSuccessMsg("Signed in successfully.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Invalid email or password.");
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (fullName.trim().length < 2) {
      setError("Please enter your full name (at least 2 characters).");
      return;
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters long.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (!termsAccepted) {
      setError("Please accept the Terms and Conditions to create an account.");
      return;
    }
    setBusy(true);
    try {
      await register(fullName.trim(), email.trim(), password, {
        country,
        terms_accepted: termsAccepted,
      });
      setSuccessMsg("Account created! Welcome to Tripora.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/forgot-password", { email: email.trim() });
      setSuccessMsg(
        "If an account exists for that email, we sent password reset instructions."
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not send reset link.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      {showWelcomeToast && !user && !authModalOpen && (
        <aside
          aria-label="Welcome sign-in invitation"
          className="fixed bottom-20 right-4 z-40 max-w-xs rounded-2xl border border-[#E9B86A]/40 bg-[#0b1f1a]/95 p-4 shadow-2xl backdrop-blur-md lg:bottom-5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Save Your Journeys
              </p>
              <p className="text-xs text-[#F5F3EC]">
                Sign in to save destinations, build multi-day trips, and sync itineraries across devices.
              </p>
            </div>
            <button
              type="button"
              onClick={dismissWelcome}
              aria-label="Dismiss welcome message"
              className="rounded-lg p-1 text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                dismissWelcome();
                openAuthModal("login");
              }}
              className="rounded-lg bg-[#E9B86A] px-3 py-1.5 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                dismissWelcome();
                openAuthModal("register");
              }}
              className="rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A] cursor-pointer"
            >
              Create Account
            </button>
          </div>
        </aside>
      )}

      {authModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#050f0c]/75 p-4 backdrop-blur-sm overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeAuthModal();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="tripora-auth-modal-title"
            className="relative w-full max-w-md rounded-3xl border border-[#F5F3EC]/15 bg-[#0b1f1a] p-6 sm:p-7 shadow-2xl space-y-5 my-auto"
          >
            <button
              type="button"
              onClick={closeAuthModal}
              aria-label="Close authentication modal"
              className="absolute right-4 top-4 rounded-full border border-[#F5F3EC]/15 bg-[#071411] p-2 text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="space-y-2 pr-8">
              <div className="text-[#F5F3EC]">
                <TriporaLogo variant="full" size={28} />
              </div>
              <h2
                id="tripora-auth-modal-title"
                className="font-heading text-xl font-bold text-[#F5F3EC]"
              >
                {mode === "login"
                  ? "Welcome back to Tripora"
                  : mode === "register"
                    ? "Create your Tripora account"
                    : "Reset your password"}
              </h2>
              <p className="text-xs text-[#A8B8B0]">
                {authModalSubtitle ||
                  (mode === "login"
                    ? "Sign in to save destinations, manage trips, and sync your itineraries."
                    : mode === "register"
                      ? "Join Tripora to plan India & international journeys effortlessly."
                      : "Enter your registered email and we will send password reset instructions.")}
              </p>
            </div>

            {mode !== "forgot" && (
              <div className="grid grid-cols-2 rounded-xl border border-[#F5F3EC]/12 bg-[#071411] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "login"
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("register");
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "register"
                      ? "bg-[#E9B86A] text-[#071411]"
                      : "text-[#A8B8B0] hover:text-[#F5F3EC]"
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-400/35 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-200">
                {error}
              </div>
            )}

            {successMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/35 px-3.5 py-2.5 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
            )}

            {mode === "login" && (
              <form onSubmit={handleLogin} className="space-y-3.5">
                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Email address</span>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-9 pr-3 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </label>

                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Password</span>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-9 pr-10 text-sm text-[#F5F3EC]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-2 p-1 text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>

                <div className="flex items-center justify-between text-xs">
                  <label className="inline-flex items-center gap-1.5 text-[#A8B8B0] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="accent-[#E9B86A]"
                    />
                    Remember me
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode("forgot");
                      setError(null);
                      setSuccessMsg(null);
                    }}
                    className="font-medium text-[#E9B86A] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E9B86A] px-4 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Sign In
                </button>

                {googleEnabled && (
                  <a
                    href={`/api/v1/auth/google/login?next=${encodeURIComponent(
                      typeof window !== "undefined" ? window.location.pathname : "/dashboard"
                    )}`}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#F5F3EC]/20 bg-[#102B26] px-4 py-2.5 text-xs font-semibold text-[#F5F3EC] hover:border-[#E9B86A]"
                  >
                    Continue with Google
                  </a>
                )}

                <p className="text-center text-xs text-[#A8B8B0]">
                  New to Tripora?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setError(null);
                    }}
                    className="font-semibold text-[#E9B86A] hover:underline cursor-pointer"
                  >
                    Create Account
                  </button>
                </p>
              </form>
            )}

            {mode === "register" && (
              <form onSubmit={handleRegister} className="space-y-3">
                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Full name</span>
                  <div className="relative">
                    <User className="absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
                    <input
                      type="text"
                      required
                      minLength={2}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-9 pr-3 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </label>

                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Email address</span>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-9 pr-3 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </label>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block space-y-1 text-xs text-[#A8B8B0]">
                    <span>Password</span>
                    <div className="relative">
                      <input
                        type={showPassword ? "text" : "password"}
                        required
                        minLength={8}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-3 pr-9 text-sm text-[#F5F3EC]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? "Hide password" : "Show password"}
                        className="absolute right-2 top-2 p-1 text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </label>

                  <label className="block space-y-1 text-xs text-[#A8B8B0]">
                    <span>Confirm password</span>
                    <div className="relative">
                      <input
                        type={showConfirm ? "text" : "password"}
                        required
                        minLength={8}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-3 pr-9 text-sm text-[#F5F3EC]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                        className="absolute right-2 top-2 p-1 text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </label>
                </div>

                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Country</span>
                  <select
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                  >
                    {POPULAR_COUNTRIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex items-start gap-2 text-xs text-[#A8B8B0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    className="mt-0.5 accent-[#E9B86A]"
                  />
                  <span>
                    I agree to Tripora&apos;s{" "}
                    <Link href="/terms" onClick={closeAuthModal} className="text-[#E9B86A] underline">
                      Terms &amp; Conditions
                    </Link>{" "}
                    and{" "}
                    <Link href="/privacy" onClick={closeAuthModal} className="text-[#E9B86A] underline">
                      Privacy Policy
                    </Link>
                    .
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E9B86A] px-4 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Create Account
                </button>
              </form>
            )}

            {mode === "forgot" && (
              <form onSubmit={handleForgot} className="space-y-3.5">
                <label className="block space-y-1 text-xs text-[#A8B8B0]">
                  <span>Registered email address</span>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-[#F5F3EC]/15 bg-[#071411] py-2 pl-9 pr-3 text-sm text-[#F5F3EC]"
                    />
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#E9B86A] px-4 py-2.5 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-60 cursor-pointer"
                >
                  {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Send Reset Instructions
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMode("login");
                    setError(null);
                    setSuccessMsg(null);
                  }}
                  className="w-full text-center text-xs font-medium text-[#E9B86A] hover:underline cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
