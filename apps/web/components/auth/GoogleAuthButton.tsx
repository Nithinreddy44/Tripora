"use client";

import React, { useEffect, useState } from "react";
import { API_BASE_URL, api } from "@/lib/api";

export function GoogleAuthButton({ nextPath = "/dashboard" }: { nextPath?: string }) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<{ enabled: boolean }>("/auth/google/status")
      .then((res) => setEnabled(Boolean(res?.enabled)))
      .catch(() => setEnabled(false));
  }, []);

  const handleClick = () => {
    if (enabled === false) {
      setNotice(
        "Google OAuth is awaiting GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in backend environment."
      );
      return;
    }
    const base = API_BASE_URL.replace(/\/$/, "");
    window.location.href = `${base}/auth/google/login?next=${encodeURIComponent(nextPath)}`;
  };

  return (
    <div className="space-y-2">
      <div className="relative my-4 flex items-center">
        <div className="flex-grow border-t border-[#F5F3EC]/12" />
        <span className="mx-3 shrink-0 text-[11px] uppercase tracking-wider text-[#A8B8B0]">
          or
        </span>
        <div className="flex-grow border-t border-[#F5F3EC]/12" />
      </div>

      <button
        type="button"
        onClick={handleClick}
        className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#F5F3EC]/20 bg-white px-4 py-2.5 text-sm font-medium text-[#071411] shadow-sm transition hover:bg-[#F5F3EC] cursor-pointer"
      >
        <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-8.97Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </button>

      {notice && (
        <p className="text-center text-[11px] text-[#E9B86A]" role="status">
          {notice}
        </p>
      )}
    </div>
  );
}
