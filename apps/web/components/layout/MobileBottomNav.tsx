"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth-context";

function ExploreDuotoneIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="currentColor"
        fillOpacity={active ? 0.16 : 0.1}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.75}
      />
      <path
        d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1 5.1-2.1Z"
        fill="currentColor"
        fillOpacity={active ? 0.85 : 0.25}
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IndiaDuotoneIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="9"
        fill="currentColor"
        fillOpacity={active ? 0.16 : 0.1}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.75}
      />
      <path
        d="M3.6 10.5h4.2l1.6 2.3-1.1 2.4 2.1 2.8m7.8-9.2-2.8 1.2-1.1 2.5 2.4 1.6-.9 3.6"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12.5" cy="11.5" r="1.4" fill="currentColor" />
    </svg>
  );
}

function PlannerDuotoneIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M3.5 6.2 9 4l6 2.2L20.5 4v13.8L15 20l-6-2.2L3.5 20V6.2Z"
        fill="currentColor"
        fillOpacity={active ? 0.18 : 0.1}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.75}
        strokeLinejoin="round"
      />
      <path d="M9 4v13.8M15 6.2V20" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="11.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

function AiDuotoneIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
      <path
        d="M11 3.5 13 8.8l5.3 2-5.3 2-2 5.3-2-5.3-5.3-2 5.3-2 2-5.3Z"
        fill="currentColor"
        fillOpacity={active ? 0.25 : 0.14}
        stroke="currentColor"
        strokeWidth={active ? 1.95 : 1.75}
        strokeLinejoin="round"
      />
      <path
        d="M18.5 15.5 19.3 17.7l2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

function AccountDuotoneIcon({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 shrink-0" fill="none" aria-hidden="true">
      <circle
        cx="12"
        cy="8.5"
        r="3.5"
        fill="currentColor"
        fillOpacity={active ? 0.28 : 0.14}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.75}
      />
      <path
        d="M5 19.5c0-3.2 3.1-5 7-5s7 1.8 7 5"
        fill="currentColor"
        fillOpacity={active ? 0.2 : 0.1}
        stroke="currentColor"
        strokeWidth={active ? 2 : 1.75}
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MobileBottomNav() {
  const pathname = usePathname();
  const { user, openAuthModal } = useAuth();

  if (pathname.startsWith("/admin")) return null;

  const items = [
    { href: "/explore", label: "Explore", Icon: ExploreDuotoneIcon },
    { href: "/india", label: "India", Icon: IndiaDuotoneIcon },
    { href: "/plan-trip", label: "Planner", Icon: PlannerDuotoneIcon },
    { href: "/assistant", label: "AI", Icon: AiDuotoneIcon },
  ];

  const accountActive = pathname.startsWith("/dashboard") || pathname.startsWith("/profile");

  return (
    <div className="lg:hidden fixed bottom-3 inset-x-3 z-40 pointer-events-none no-print">
      <nav
        aria-label="Mobile quick navigation"
        className="pointer-events-auto mx-auto max-w-md rounded-3xl border border-[#F5F3EC]/15 bg-[#0b1f1a]/95 p-1.5 shadow-[0_14px_38px_rgba(7,20,17,0.28)] backdrop-blur-xl"
      >
        <ul className="grid grid-cols-5 gap-1">
          {items.map((item) => {
            const Icon = item.Icon;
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
                      ? "bg-[#E9B86A] text-[#071411] shadow-[0_4px_14px_rgba(233,184,106,0.35)]"
                      : "text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC]"
                  }`}
                >
                  <Icon active={active} />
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
                    ? "bg-[#E9B86A] text-[#071411] shadow-[0_4px_14px_rgba(233,184,106,0.35)]"
                    : "text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC]"
                }`}
              >
                <AccountDuotoneIcon active={accountActive} />
                <span className="truncate max-w-full">Account</span>
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal("login")}
                className="flex w-full flex-col items-center justify-center gap-1 rounded-2xl py-2 px-1 text-[10px] font-semibold text-[#A8B8B0] hover:bg-[#F5F3EC]/8 hover:text-[#F5F3EC] transition-all duration-150 cursor-pointer"
              >
                <AccountDuotoneIcon active={false} />
                <span className="truncate max-w-full">Sign In</span>
              </button>
            )}
          </li>
        </ul>
      </nav>
    </div>
  );
}
