"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, ExternalLink, RotateCcw, Shield, Trash2, Upload } from "lucide-react";
import { api, API_BASE_URL } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { SiteHeader } from "@/components/layout/SiteHeader";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";

const INTEREST_OPTIONS = [
  "culture",
  "beaches",
  "heritage",
  "religious_places",
  "nature",
  "food",
  "family_activities",
  "adventure",
];

function getCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[2]) : null;
}

export default function ProfileSettingsPage() {
  const router = useRouter();
  const { user, refreshUser, logout } = useAuth();
  const { setCurrency, setLocale, setUnitSystem } = useLocale();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState(user?.full_name || "");
  const [avatarUrl, setAvatarUrl] = useState(user?.avatar_url || "");
  const [bio, setBio] = useState(user?.bio || "");
  const [homeCountry, setHomeCountry] = useState(user?.home_country_code || "");
  const [homeCity, setHomeCity] = useState(user?.home_city || "");
  const [visibility, setVisibility] = useState<"private" | "public">(
    user?.profile_visibility || "private"
  );

  const [preferredCurrency, setPreferredCurrency] = useState(user?.preferred_currency || "USD");
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferred_language || "en");
  const [unitSys, setUnitSys] = useState<"metric" | "imperial">(user?.unit_system || "metric");
  const [interests, setInterests] = useState<string[]>([]);
  const [budgetTier, setBudgetTier] = useState("moderate");
  const [pace, setPace] = useState("balanced");
  const [transportPref, setTransportPref] = useState("");
  const [accommodationPref, setAccommodationPref] = useState("");
  const [travelStyle, setTravelStyle] = useState("");
  const [allowLocation, setAllowLocation] = useState(false);
  const [trackActivity, setTrackActivity] = useState(true);

  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [totpSetup, setTotpSetup] = useState<{ secret: string; provisioning_uri: string } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const { data: prefsData } = useQuery({
    queryKey: ["my-preferences"],
    queryFn: () =>
      api.get<{
        preferred_language: string;
        preferred_currency: string;
        unit_system: "metric" | "imperial";
        travel_interests: string[];
        default_budget_tier: string;
        default_pace: string;
        preferred_transportation?: string | null;
        preferred_accommodation?: string | null;
        travel_style?: string | null;
        allow_location_services: boolean;
        track_activity: boolean;
      }>("/users/me/preferences"),
    enabled: Boolean(user),
  });

  useEffect(() => {
    if (user) {
      setFullName(user.full_name || "");
      setAvatarUrl(user.avatar_url || "");
      setBio(user.bio || "");
      setHomeCountry(user.home_country_code || "");
      setHomeCity(user.home_city || "");
      setVisibility(user.profile_visibility || "private");
    }
  }, [user]);

  useEffect(() => {
    if (prefsData) {
      setPreferredCurrency(prefsData.preferred_currency);
      setPreferredLanguage(prefsData.preferred_language);
      setUnitSys(prefsData.unit_system);
      setInterests(prefsData.travel_interests || []);
      setBudgetTier(prefsData.default_budget_tier || "moderate");
      setPace(prefsData.default_pace || "balanced");
      setTransportPref(prefsData.preferred_transportation || "");
      setAccommodationPref(prefsData.preferred_accommodation || "");
      setTravelStyle(prefsData.travel_style || "");
      setAllowLocation(Boolean(prefsData.allow_location_services));
      setTrackActivity(prefsData.track_activity ?? true);
    }
  }, [prefsData]);

  const { data: sessions = [] } = useQuery({
    queryKey: ["my-sessions"],
    queryFn: () =>
      api.get<Array<{ id: string; user_agent?: string; ip_address?: string; created_at: string }>>(
        "/users/me/sessions"
      ),
    enabled: Boolean(user),
  });

  const { data: securityLogs = [] } = useQuery({
    queryKey: ["my-security-activity"],
    queryFn: () =>
      api.get<Array<{ id: string; action: string; ip_address?: string; created_at: string }>>(
        "/users/me/activity-security"
      ),
    enabled: Boolean(user),
  });

  if (!user) {
    return (
      <div className="flex min-h-screen flex-col bg-[#071411]">
        <SiteHeader />
        <main id="main-content" className="flex-1 p-12 text-center text-[#A8B8B0]">
          Please sign in to access profile and security settings.
        </main>
        <SiteFooter />
      </div>
    );
  }

  const handleAvatarUpload = async (file: File) => {
    setUploading(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const csrf = getCookie("tripora_csrf");
      const res = await fetch(`${API_BASE_URL}/media/upload`, {
        method: "POST",
        credentials: "include",
        headers: csrf ? { "X-CSRF-Token": csrf } : {},
        body: form,
      });
      if (!res.ok) throw new Error("Upload failed (JPEG/PNG/WebP under 5MB only)");
      const uploaded = (await res.json()) as { url: string };
      setAvatarUrl(uploaded.url);
      setMessage("Profile photo uploaded — click Save Settings to apply.");
    } catch (err: unknown) {
      setMessage(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const toggleInterest = (tag: string) => {
    setInterests((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const saveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    await api.patch("/users/me", {
      full_name: fullName || user.full_name,
      avatar_url: avatarUrl,
      bio,
      home_country_code: homeCountry,
      home_city: homeCity,
      profile_visibility: visibility,
    });
    await api.patch("/users/me/preferences", {
      preferred_currency: preferredCurrency,
      preferred_language: preferredLanguage,
      unit_system: unitSys,
      travel_interests: interests,
      default_budget_tier: budgetTier,
      default_pace: pace,
      preferred_transportation: transportPref,
      preferred_accommodation: accommodationPref,
      travel_style: travelStyle,
      allow_location_services: allowLocation,
      track_activity: trackActivity,
    });
    setCurrency(preferredCurrency);
    if (["en", "hi", "ta"].includes(preferredLanguage)) {
      setLocale(preferredLanguage as "en" | "hi" | "ta");
    }
    setUnitSystem(unitSys);
    await refreshUser();
    await queryClient.invalidateQueries({ queryKey: ["my-preferences"] });
    setMessage("Profile, travel preferences, and privacy settings saved.");
  };

  const handleClearPreferences = async () => {
    await api.post("/users/me/preferences/clear", {});
    await queryClient.invalidateQueries({ queryKey: ["my-preferences"] });
    await refreshUser();
    setMessage("Travel preferences cleared back to defaults.");
  };

  const handleRevokeAllSessions = async () => {
    await api.post("/users/me/sessions/revoke-all", {});
    await queryClient.invalidateQueries({ queryKey: ["my-sessions"] });
    await queryClient.invalidateQueries({ queryKey: ["my-security-activity"] });
    setMessage("All sessions revoked.");
  };

  const handleStart2FA = async () => {
    const res = await api.post<{ secret: string; provisioning_uri: string }>("/auth/2fa/setup");
    setTotpSetup(res);
  };

  const handleConfirm2FA = async () => {
    await api.post(`/auth/2fa/verify?code=${encodeURIComponent(totpCode)}`);
    setTotpSetup(null);
    setTotpCode("");
    await refreshUser();
    setMessage("Two-factor authentication enabled.");
  };

  const handleExport = async () => {
    const data = await api.get("/users/me/export");
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "tripora-account-export.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteAccount = async () => {
    await api.delete("/users/me");
    await logout();
    router.push("/");
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#071411]">
      <SiteHeader />
      <main id="main-content" tabIndex={-1} className="flex-1 mx-auto w-full max-w-5xl px-4 py-10 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E9B86A]">
              Account, Preferences & Security
            </p>
            <h1 className="mt-1 font-heading text-3xl font-bold text-[#F5F3EC]">
              Profile & Privacy Controls
            </h1>
          </div>
          {visibility === "public" && (
            <Link
              href={`/travelers/${user.id}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/45 px-4 py-2 text-xs font-semibold text-[#E9B86A] hover:bg-[#102B26]"
            >
              View Public Profile <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>

        <form onSubmit={saveSettings} className="space-y-6">
          {/* Identity & Visibility */}
          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-6 space-y-4">
            <h2 className="font-heading text-lg font-semibold text-[#F5F3EC]">Traveler Profile</h2>

            <div className="flex flex-wrap items-center gap-4">
              <div className="h-16 w-16 rounded-2xl border border-[#F5F3EC]/20 bg-[#071411] overflow-hidden flex items-center justify-center">
                {avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatarUrl} alt={fullName} className="h-full w-full object-cover" />
                ) : (
                  <span className="font-heading text-xl font-bold text-[#E9B86A]">
                    {(fullName || user.email).charAt(0).toUpperCase()}
                  </span>
                )}
              </div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-4 py-2 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]">
                <Upload className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                {uploading ? "Uploading..." : "Upload Photo (JPEG/PNG/WebP)"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleAvatarUpload(f);
                  }}
                />
              </label>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="block text-xs text-[#A8B8B0] mb-1">
                  Display name
                </label>
                <input
                  id="prof-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                />
              </div>

              <div>
                <label htmlFor="prof-vis" className="block text-xs text-[#A8B8B0] mb-1">
                  Profile visibility
                </label>
                <select
                  id="prof-vis"
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as "private" | "public")}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="private">Private (default — hidden from public)</option>
                  <option value="public">Public profile (shows public posts & shared trips only)</option>
                </select>
              </div>

              <div>
                <label htmlFor="prof-country" className="block text-xs text-[#A8B8B0] mb-1">
                  Country code (optional)
                </label>
                <input
                  id="prof-country"
                  type="text"
                  maxLength={4}
                  placeholder="e.g. IN, US, JP"
                  value={homeCountry}
                  onChange={(e) => setHomeCountry(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                />
              </div>

              <div>
                <label htmlFor="prof-city" className="block text-xs text-[#A8B8B0] mb-1">
                  Home city (optional)
                </label>
                <input
                  id="prof-city"
                  type="text"
                  placeholder="e.g. Bengaluru"
                  value={homeCity}
                  onChange={(e) => setHomeCity(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs text-[#A8B8B0] mb-1">
                Short biography (optional)
              </label>
              <textarea
                id="prof-bio"
                rows={2}
                maxLength={500}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share a brief travel bio..."
                className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
              />
            </div>
          </section>

          {/* Travel Preferences */}
          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-[#F5F3EC]">
                Travel Preferences (Syncs with Tripora AI)
              </h2>
              <button
                type="button"
                onClick={() => void handleClearPreferences()}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/20 px-3 py-1.5 text-xs text-[#A8B8B0] hover:text-[#F5F3EC]"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Preferences
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="pref-currency" className="block text-xs text-[#A8B8B0] mb-1">
                  Preferred currency
                </label>
                <select
                  id="pref-currency"
                  value={preferredCurrency}
                  onChange={(e) => setPreferredCurrency(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="USD">USD ($)</option>
                  <option value="INR">INR (₹)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="JPY">JPY (¥)</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-lang" className="block text-xs text-[#A8B8B0] mb-1">
                  Language
                </label>
                <select
                  id="pref-lang"
                  value={preferredLanguage}
                  onChange={(e) => setPreferredLanguage(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="en">English</option>
                  <option value="hi">हिन्दी</option>
                  <option value="ta">தமிழ்</option>
                </select>
              </div>
              <div>
                <label htmlFor="pref-units" className="block text-xs text-[#A8B8B0] mb-1">
                  Distance units
                </label>
                <select
                  id="pref-units"
                  value={unitSys}
                  onChange={(e) => setUnitSys(e.target.value as "metric" | "imperial")}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="metric">Metric (km)</option>
                  <option value="imperial">Imperial (mi)</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-budget" className="block text-xs text-[#A8B8B0] mb-1">
                  Preferred budget tier
                </label>
                <select
                  id="pref-budget"
                  value={budgetTier}
                  onChange={(e) => setBudgetTier(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="budget">Budget</option>
                  <option value="moderate">Moderate</option>
                  <option value="luxury">Luxury</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-pace" className="block text-xs text-[#A8B8B0] mb-1">
                  Preferred pace
                </label>
                <select
                  id="pref-pace"
                  value={pace}
                  onChange={(e) => setPace(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="relaxed">Relaxed</option>
                  <option value="balanced">Balanced</option>
                  <option value="packed">Packed</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-style" className="block text-xs text-[#A8B8B0] mb-1">
                  Travel style
                </label>
                <input
                  id="pref-style"
                  type="text"
                  placeholder="e.g. Cultural Immersion, Island Hopping"
                  value={travelStyle}
                  onChange={(e) => setTravelStyle(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                />
              </div>

              <div>
                <label htmlFor="pref-transport" className="block text-xs text-[#A8B8B0] mb-1">
                  Preferred transportation
                </label>
                <select
                  id="pref-transport"
                  value={transportPref}
                  onChange={(e) => setTransportPref(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="">No preference</option>
                  <option value="train">Rail / Train</option>
                  <option value="driving">Car / Driving</option>
                  <option value="walking">Walkable Transit</option>
                  <option value="bus">Intercity Bus</option>
                </select>
              </div>

              <div>
                <label htmlFor="pref-accomm" className="block text-xs text-[#A8B8B0] mb-1">
                  Accommodation category
                </label>
                <select
                  id="pref-accomm"
                  value={accommodationPref}
                  onChange={(e) => setAccommodationPref(e.target.value)}
                  className="w-full rounded-xl border border-[#F5F3EC]/20 bg-[#071411] px-3 py-2 text-sm text-[#F5F3EC]"
                >
                  <option value="">No preference</option>
                  <option value="boutique">Boutique Stay</option>
                  <option value="guesthouse">Heritage Guesthouse</option>
                  <option value="resort">Coastal Resort</option>
                  <option value="budget_hotel">Budget Hotel</option>
                </select>
              </div>
            </div>

            <div>
              <p className="text-xs text-[#A8B8B0] mb-2">Travel interests</p>
              <div className="flex flex-wrap gap-2">
                {INTEREST_OPTIONS.map((tag) => {
                  const active = interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleInterest(tag)}
                      className={`rounded-full px-3.5 py-1.5 text-xs capitalize transition-colors ${
                        active
                          ? "bg-[#E9B86A] font-semibold text-[#071411]"
                          : "border border-[#F5F3EC]/15 bg-[#071411] text-[#F5F3EC]"
                      }`}
                    >
                      {tag.replace("_", " ")}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2 pt-2">
              <label className="flex items-center gap-3 text-xs text-[#F5F3EC]">
                <input
                  type="checkbox"
                  checked={trackActivity}
                  onChange={(e) => setTrackActivity(e.target.checked)}
                />
                Record recent dashboard activity (viewed destinations, edited trips & saved items)
              </label>
              <label className="flex items-center gap-3 text-xs text-[#F5F3EC]">
                <input
                  type="checkbox"
                  checked={allowLocation}
                  onChange={(e) => setAllowLocation(e.target.checked)}
                />
                Allow approximate location context when exploring maps
              </label>
            </div>

            {message && <p className="text-xs text-emerald-300">{message}</p>}
            <Button type="submit">Save Profile & Preferences</Button>
          </section>
        </form>

        {/* Security, Sessions, Export & Deletion */}
        <div className="grid gap-6 md:grid-cols-2">
          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-lg font-semibold text-[#F5F3EC] flex items-center gap-2">
                <Shield className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                2FA & Active Sessions ({sessions.length})
              </h2>
              {sessions.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleRevokeAllSessions()}
                  className="text-xs text-red-300 hover:underline"
                >
                  Revoke All
                </button>
              )}
            </div>

            {!user.totp_enabled && !totpSetup && (
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleStart2FA()}>
                Enable 2FA Authenticator
              </Button>
            )}
            {totpSetup && (
              <div className="rounded-xl bg-[#071411] p-4 space-y-2 text-xs">
                <p>
                  TOTP Secret: <code className="text-[#E9B86A]">{totpSetup.secret}</code>
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="6-digit code"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    className="rounded-lg border border-[#F5F3EC]/20 bg-[#102B26] px-3 py-1.5 text-[#F5F3EC]"
                  />
                  <Button type="button" size="sm" onClick={() => void handleConfirm2FA()}>
                    Verify
                  </Button>
                </div>
              </div>
            )}

            <ul className="space-y-2">
              {sessions.slice(0, 5).map((s) => (
                <li
                  key={s.id}
                  className="flex items-center justify-between rounded-xl bg-[#071411]/60 px-3 py-2 text-xs"
                >
                  <div className="truncate pr-3">
                    <p className="text-[#F5F3EC] truncate">{s.user_agent || "Browser Session"}</p>
                    <p className="text-[#A8B8B0]">{s.ip_address || "Local"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await api.delete(`/users/me/sessions/${s.id}`);
                      await queryClient.invalidateQueries({ queryKey: ["my-sessions"] });
                    }}
                    className="text-red-400 hover:underline shrink-0"
                  >
                    Revoke
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-3xl border border-[#F5F3EC]/12 bg-[#102B26]/70 p-6 space-y-4">
            <h2 className="font-heading text-lg font-semibold text-[#F5F3EC]">
              Security Activity & Privacy Controls
            </h2>
            <ul className="max-h-40 overflow-y-auto space-y-1.5 text-xs">
              {securityLogs.slice(0, 8).map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between rounded-lg bg-[#071411]/55 px-3 py-1.5"
                >
                  <span className="text-[#F5F3EC]">{entry.action}</span>
                  <span className="text-[#A8B8B0]">
                    {new Date(entry.created_at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-3 pt-2 border-t border-[#F5F3EC]/10">
              <Button type="button" variant="secondary" size="sm" onClick={() => void handleExport()}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Export My Data (JSON)
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                onClick={() => setDeleteModalOpen(true)}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete Account
              </Button>
            </div>
          </section>
        </div>

        <Modal open={deleteModalOpen} onClose={() => setDeleteModalOpen(false)} title="Confirm Account Deletion">
          <p className="text-sm text-[#A8B8B0] mb-5">
            Deleting your Tripora account disables access immediately and revokes all active
            sessions. Do you want to proceed?
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" size="sm" onClick={() => setDeleteModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" size="sm" onClick={() => void handleDeleteAccount()}>
              Delete Permanently
            </Button>
          </div>
        </Modal>
      </main>
      <SiteFooter />
    </div>
  );
}
