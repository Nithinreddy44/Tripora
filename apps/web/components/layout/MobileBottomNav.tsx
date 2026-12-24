"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass, Globe2, Map, Sparkles, User } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user, openAuthModal } = useAuth();

  if (pathname.startsWith("/admin")) return null;

  const items = [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/india", label: "India", icon: Globe2 },
    { href: "/plan-trip", label: "Planner", icon: Map },
    { href: "/assistant", label: "AI", icon: Sparkles },
  ];

  const accountActive = pathname.startsWith("/dashboard") || pathname.startsWith("/profile");

  return (
    <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 pointer-events-none no-print">
      <nav
        aria-label="Mobile quick navigation"
        className="pointer-events-auto mx-auto max-w-md rounded-3xl border border-[#F5F3EC]/15 bg-[#0b1f1a]/92 p-1.5 shadow-[0_12px_36px_rgba(7,20,17,0.45)] backdrop-blur-xl"
      >
        <ul className="grid grid-cols-5 gap-1">
          {items.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/explore"
                ? pathname.startsWith("/explore") || pathname.startsWith("/destinations")
                : pathname.startsWith(item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 px-1 text-[10px] font-semibold transition-all duration-150 ${
                    active
                      ? "bg-[#E9B86A] text-[#102B26] shadow-sm"
                      : "text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC]"
                  }`}
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={active ? 2.2 : 1.9} aria-hidden="true" />
                  <span className="truncate max-w-full">{item.label}</span>
                </Link>
              </li>
            );
          })}

          <li>
            {user ? (
              <Link
                href="/dashboard"
                aria-current={accountActive ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 px-1 text-[10px] font-semibold transition-all duration-150 ${
                  accountActive
                    ? "bg-[#E9B86A] text-[#102B26] shadow-sm"
                    : "text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC]"
                }`}
              >
                <User className="h-[18px] w-[18px] shrink-0" strokeWidth={accountActive ? 2.2 : 1.9} aria-hidden="true" />
                <span className="truncate max-w-full">Account</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="flex w-full flex-col items-center justify-center gap-1 rounded-2xl py-2 px-1 text-[10px] font-semibold text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC] transition-all duration-150 cursor-pointer"
              >
                <User className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} aria-hidden="true" />
                <span className="truncate max-w-full">Sign In</span>
              </button>
            )}
          </li>
        </ul>
      </nav>
    </div>
  );
}
