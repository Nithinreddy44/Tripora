"use client";

import React, { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";

export function PwaRegister() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    setOffline(!navigator.onLine);
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);

    if ("serviceWorker" in navigator) {
      const isLocal =
        window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (isLocal) {
        navigator.serviceWorker.getRegistrations().then((regs) => {
          regs.forEach((r) => void r.unregister());
        });
      } else {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          // Ignore service worker registration errors in unsupported contexts
        });
      }
    }

    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 lg:bottom-4 left-4 z-50 inline-flex items-center gap-2 rounded-full border border-[#E9B86A]/45 bg-[#102B26] px-4 py-2 text-xs font-medium text-[#E9B86A] shadow-lg"
    >
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      Offline mode — showing cached guides &amp; itineraries
    </div>
  );
}
