"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookMarked, Compass, Map, Sparkles, User } from "lucide-react";
import { useAuth } from "@/lib/auth-context";

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();

  if (pathname.startsWith("/admin")) return null;

  const items = [
    { href: "/explore", label: "Explore", icon: Compass },
    { href: "/plan-trip", label: "Planner", icon: Map },
    { href: "/assistant", label: "AI", icon: Sparkles },
    {
      href: user ? "/my-bookings" : "/stays",
      label: user ? "Bookings" : "Stays",
      icon: BookMarked,
    },
    {
      href: user ? "/dashboard" : "/login",
      label: user ? "Universe" : "Sign In",
      icon: User,
    },
  ];

  return (
    <nav
      aria-label="Mobile quick navigation"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#F5F3EC]/12 bg-[#071411]/95 backdrop-blur-md no-print"
    >
      <ul className="grid grid-cols-5">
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
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors ${
                  active ? "text-[#E9B86A]" : "text-[#A7B7B0] hover:text-[#F5F3EC]"
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
