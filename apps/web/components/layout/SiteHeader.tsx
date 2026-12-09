"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, BookMarked, Menu, Monitor, Moon, Search, ShieldCheck, Sun, User, X } from "lucide-react";
import { TriporaLogo } from "@/components/brand/TriporaLogo";
import { useAuth } from "@/lib/auth-context";
import { useLocale } from "@/lib/locale-context";
import { useTheme } from "@/lib/theme-context";
import { MobileBottomNav } from "./MobileBottomNav";

const NAV_LINKS = [
  { href: "/explore", key: "explore" },
  { href: "/india", key: "india" },
  { href: "/travel", key: "travelHub" },
  { href: "/plan-trip", key: "planTrip" },
  { href: "/assistant", key: "assistant" },
  { href: "/community", key: "community" },
];

export function SiteHeader() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { currency, setCurrency, locale, setLocale, t } = useLocale();
  const { theme, cycleTheme } = useTheme();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const isTransparentHero = pathname === "/" && !scrolled && !mobileOpen;

  const isAdmin = Boolean(
    user?.roles?.some((r) =>
      ["super_admin", "admin", "content_manager", "moderator", "support_agent"].includes(r)
    )
  );

  return (
    <>
    <header
      className={`sticky top-0 z-40 transition-colors duration-300 ${
        isTransparentHero
          ? "border-b border-transparent bg-transparent"
          : "border-b border-[#F5F3EC]/10 bg-[#071411]/95 backdrop-blur-md"
      }`}
    >
      <div className="mx-auto flex h-16 max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          aria-label="Tripora Home"
          className="inline-flex items-center text-[#F5F3EC] hover:text-[#E9B86A] transition-colors"
        >
          <TriporaLogo variant="full" size={34} />
        </Link>

        <nav aria-label="Primary" className="hidden lg:flex items-center">
          <ul className="flex items-center gap-7">
            {NAV_LINKS.map((item) => {
              const baseHref = item.href.split("#")[0] || "/";
              const active =
                item.href === "/explore"
                  ? pathname === "/explore"
                  : item.href === "/india"
                  ? pathname.startsWith("/india")
                  : item.href === "/travel"
                  ? pathname.startsWith("/travel")
                  : item.href === "/plan-trip"
                  ? pathname.startsWith("/plan-trip")
                  : item.href === "/assistant"
                  ? pathname.startsWith("/assistant")
                  : item.href === "/community"
                  ? pathname.startsWith("/community")
                  : false;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={`py-5 text-sm font-medium transition-colors border-b-2 ${
                      active
                        ? "border-[#E9B86A] text-[#F5F3EC]"
                        : "border-transparent text-[#A8B8B0] hover:text-[#F5F3EC]"
                    }`}
                    data-base={baseHref}
                  >
                    {t(item.key)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="hidden lg:flex items-center gap-3.5">
          <Link
            href="/explore"
            aria-label="Search destinations"
            className="rounded-lg p-2 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC] transition-colors"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </Link>

          <div className="flex items-center gap-2 border-r border-[#F5F3EC]/12 pr-3.5">
            <label className="visually-hidden" htmlFor="header-currency">
              Currency
            </label>
            <select
              id="header-currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="rounded-md bg-transparent px-1.5 py-1 text-xs font-medium text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
            >
              <option value="USD" className="bg-[#0b1c18]">USD</option>
              <option value="INR" className="bg-[#0b1c18]">INR</option>
              <option value="EUR" className="bg-[#0b1c18]">EUR</option>
              <option value="JPY" className="bg-[#0b1c18]">JPY</option>
            </select>

            <label className="visually-hidden" htmlFor="header-language">
              Language
            </label>
            <select
              id="header-language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as "en" | "hi" | "ta" | "te" | "ml" | "kn")}
              className="rounded-md bg-transparent px-1.5 py-1 text-xs font-medium text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
            >
              <option value="en" className="bg-[#0b1c18]">EN</option>
              <option value="hi" className="bg-[#0b1c18]">HI</option>
              <option value="ta" className="bg-[#0b1c18]">TA</option>
              <option value="te" className="bg-[#0b1c18]">TE</option>
              <option value="ml" className="bg-[#0b1c18]">ML</option>
              <option value="kn" className="bg-[#0b1c18]">KN</option>
            </select>
            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${theme} (click to switch)`}
              title={`Theme: ${theme === "system" ? "Device Auto" : theme === "light" ? "Light" : "Dark"}`}
              className="rounded-md p-1.5 text-[#A8B8B0] hover:bg-[#102B26] hover:text-[#F5F3EC] transition-colors cursor-pointer"
            >
              {theme === "light" ? (
                <Sun className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
              ) : theme === "dark" ? (
                <Moon className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
              ) : (
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {user ? (
            <div className="flex items-center gap-2">
              {isAdmin && (
                <Link
                  href="/admin"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E9B86A]/40 px-3 py-1.5 text-xs font-medium text-[#E9B86A] hover:bg-[#102B26]"
                >
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Control Center
                </Link>
              )}
              <Link
                href="/my-bookings"
                aria-label="My Bookings"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 bg-[#102B26] px-2.5 py-1.5 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]/50"
              >
                <BookMarked className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                {t("bookings")}
              </Link>
              <Link
                href="/notifications"
                aria-label="Notifications"
                className="rounded-lg border border-[#F5F3EC]/15 bg-[#102B26] p-1.5 text-[#A8B8B0] hover:border-[#E9B86A] hover:text-[#E9B86A]"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/dashboard"
                className="inline-flex items-center gap-2 rounded-lg bg-[#102B26] border border-[#F5F3EC]/15 px-3.5 py-1.5 text-sm font-medium text-[#F5F3EC] hover:border-[#E9B86A]/50"
              >
                <User className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
                {user.full_name.split(" ")[0]}
              </Link>
              <button
                type="button"
                onClick={logout}
                className="px-2 py-1.5 text-xs text-[#A8B8B0] hover:text-[#F5F3EC] cursor-pointer"
              >
                {t("signOut")}
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                href="/login"
                className="px-2 py-1.5 text-sm font-medium text-[#A8B8B0] hover:text-[#F5F3EC]"
              >
                {t("signIn")}
              </Link>
              <Link
                href="/register"
                className="rounded-lg bg-[#E9B86A] px-4 py-2 text-sm font-semibold text-[#071411] hover:bg-[#f0c67e]"
              >
                {t("getStarted")}
              </Link>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          aria-expanded={mobileOpen}
          aria-controls="mobile-nav-panel"
          aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
          className="inline-flex lg:hidden items-center gap-2 rounded-lg border border-[#F5F3EC]/20 bg-[#102B26] px-3 py-1.5 text-sm font-medium text-[#F5F3EC]"
        >
          {mobileOpen ? (
            <X className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Menu className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Menu</span>
        </button>
      </div>

      {mobileOpen && (
        <div
          id="mobile-nav-panel"
          className="lg:hidden border-t border-[#F5F3EC]/10 bg-[#0b1f1a] px-4 py-4 space-y-3"
        >
          <nav aria-label="Mobile Primary">
            <ul className="divide-y divide-[#F5F3EC]/8">
              {NAV_LINKS.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className="block py-3 text-base font-medium text-[#F5F3EC] hover:text-[#E9B86A]"
                  >
                    {t(item.key)}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-[#F5F3EC]/10">
            <select
              aria-label="Currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="rounded-lg border border-[#F5F3EC]/20 bg-[#102B26] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              <option value="USD">USD</option>
              <option value="INR">INR</option>
              <option value="EUR">EUR</option>
              <option value="JPY">JPY</option>
            </select>

            <select
              aria-label="Language"
              value={locale}
              onChange={(e) => setLocale(e.target.value as "en" | "hi" | "ta" | "te" | "ml" | "kn")}
              className="rounded-lg border border-[#F5F3EC]/20 bg-[#102B26] px-3 py-2 text-sm text-[#F5F3EC]"
            >
              <option value="en">EN</option>
              <option value="hi">HI</option>
              <option value="ta">TA</option>
              <option value="te">TE</option>
              <option value="ml">ML</option>
              <option value="kn">KN</option>
            </select>

            <button
              type="button"
              onClick={cycleTheme}
              aria-label={`Theme: ${theme}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/20 bg-[#102B26] px-3 py-2 text-xs text-[#F5F3EC]"
            >
              {theme === "light" ? (
                <Sun className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
              ) : theme === "dark" ? (
                <Moon className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
              ) : (
                <Monitor className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
              )}
              {theme === "system" ? "Device" : theme === "light" ? "Light" : "Dark"}
            </button>

            {user ? (
              <>
                <Link
                  href="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#1D7162] px-4 py-2 text-sm font-medium text-[#F5F3EC]"
                >
                  Dashboard
                </Link>
                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-lg border border-[#E9B86A]/40 px-4 py-2 text-sm font-medium text-[#E9B86A]"
                  >
                    Admin
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="px-3 py-2 text-sm text-[#A8B8B0]"
                >
                  {t("signOut")}
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg border border-[#F5F3EC]/20 px-4 py-2 text-sm text-[#F5F3EC]"
                >
                  {t("signIn")}
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileOpen(false)}
                  className="rounded-lg bg-[#E9B86A] px-4 py-2 text-sm font-semibold text-[#071411]"
                >
                  {t("getStarted")}
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
    <MobileBottomNav />
    </>
  );
}

export { SiteHeader as NavigationBar };
