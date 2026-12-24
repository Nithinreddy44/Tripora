"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  Bot,
  Compass,
  CreditCard,
  Flag,
  Image as ImageIcon,
  LayoutDashboard,
  MapPin,
  Menu,
  ShieldAlert,
  Sliders,
  Users,
  X,
  ArrowLeft,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";

const ADMIN_NAV = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/destinations", label: "Destinations", icon: Compass },
  { href: "/admin/attractions", label: "Attractions", icon: MapPin },
  { href: "/admin/images", label: "Image Review", icon: ImageIcon },
  { href: "/admin/users", label: "Users & Roles", icon: Users },
  { href: "/admin/moderation", label: "Moderation", icon: ShieldAlert },
  { href: "/admin/providers", label: "API Providers", icon: Activity },
  { href: "/admin/financials", label: "Financials & Refunds", icon: CreditCard },
  { href: "/admin/ai", label: "AI Monitoring", icon: Bot },
  { href: "/admin/settings", label: "Settings & Audit", icon: Sliders },
];

export function AdminShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, loading, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const hasAdminRole = Boolean(
    user?.roles?.some((r) =>
      ["super_admin", "admin", "content_manager", "moderator", "support_agent"].includes(r)
    )
  );

  if (loading) {
    return (
      <div className="admin-shell min-h-screen flex items-center justify-center p-8 text-slate-600">
        Verifying administrative session...
      </div>
    );
  }

  if (!user || !hasAdminRole) {
    return (
      <div className="admin-shell min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <Flag className="mx-auto h-10 w-10 text-amber-600 mb-3" aria-hidden="true" />
          <h1 className="text-xl font-bold text-slate-900">
            Administrative Authorization Required
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            {user
              ? "Your account does not hold administrative permissions for the Tripora Control Center."
              : "Sign in with an authorized administrator account to access operations."}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              href={user ? "/dashboard" : "/login?next=/admin"}
              className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
            >
              {user ? "Return to Dashboard" : "Admin Sign In"}
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-slate-300 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Public Site
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-shell min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col border-r border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <Link href="/admin" className="font-heading text-sm font-bold tracking-[0.12em] text-slate-900">
            TRIPORA OPS
          </Link>
          <span className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            {user.roles[0]}
          </span>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 p-3 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`group flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all duration-150 ${
                  active
                    ? "bg-slate-900 text-white shadow-sm"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 hover:translate-x-0.5"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 space-y-2 text-xs">
          <Link
            href="/"
            className="flex items-center gap-2 text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Customer Website
          </Link>
          <button
            type="button"
            onClick={logout}
            className="text-left text-red-600 hover:underline"
          >
            Sign out ({user.email})
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white border-r border-slate-200 p-4 space-y-2">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <span className="font-bold text-sm">TRIPORA OPS</span>
              <button
                type="button"
                aria-label="Close sidebar"
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="Mobile admin navigation" className="space-y-1">
              {ADMIN_NAV.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setSidebarOpen(false)}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${
                      active ? "bg-slate-900 text-white" : "text-slate-700"
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>
          <div
            className="flex-1 bg-slate-900/40"
            onClick={() => setSidebarOpen(false)}
          />
        </div>
      )}

      {/* Main workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-slate-200 bg-white px-4 py-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open admin menu"
              className="lg:hidden rounded-lg border border-slate-200 p-2 text-slate-700"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div>
              <h1 className="font-heading text-lg sm:text-xl font-bold text-slate-900">
                {title}
              </h1>
              {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
            </div>
          </div>
          <span className="hidden sm:inline text-xs text-slate-500">
            Signed in as <strong className="text-slate-800">{user.full_name}</strong>
          </span>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 p-4 sm:p-8 space-y-6">
          {children}
        </main>
      </div>
    </div>
  );
}
