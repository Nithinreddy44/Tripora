"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { BookmarkPlus, Check, MessageCircle, Printer, Share2 } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface SharedTripActionsBarProps {
  token: string;
  tripTitle: string;
  destinationName?: string | null;
  durationDays: number;
}

export function buildWhatsAppShareUrl(params: {
  title: string;
  destinationName?: string | null;
  durationDays?: number;
  shareUrl: string;
}): string {
  const destPart = params.destinationName ? ` (${params.destinationName})` : "";
  const daysPart = params.durationDays ? ` — ${params.durationDays}-day itinerary` : "";
  const text = `Check out my Tripora trip: ${params.title}${destPart}${daysPart}\n${params.shareUrl}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function openPrintableTripHtml(printableHtml: string) {
  const win = window.open("", "_blank", "noopener,noreferrer");
  if (win) {
    win.document.write(printableHtml);
    win.document.close();
    win.focus();
    win.print();
    return true;
  }
  return false;
}

export function SharedTripActionsBar({
  token,
  tripTitle,
  destinationName,
  durationDays,
}: SharedTripActionsBarProps) {
  const { user } = useAuth();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/trips/shared/${token}`
      : `/trips/shared/${token}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleWhatsApp = () => {
    const waUrl = buildWhatsAppShareUrl({
      title: tripTitle,
      destinationName,
      durationDays,
      shareUrl,
    });
    window.open(waUrl, "_blank", "noopener,noreferrer");
  };

  const handleSaveToMyTrips = async () => {
    if (!user) {
      router.push(`/login?next=${encodeURIComponent(`/trips/shared/${token}`)}`);
      return;
    }
    setSaving(true);
    try {
      const saved = await api.post<{ id: string }>(`/shared-trips/${encodeURIComponent(token)}/save`, {});
      setSavedNotice("Saved to My Trips!");
      router.push(`/trips/${saved.id}`);
    } catch {
      setSavedNotice("Could not save trip. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="no-print mt-5 flex flex-wrap items-center gap-2.5">
      <button
        type="button"
        onClick={handleSaveToMyTrips}
        disabled={saving}
        className="inline-flex items-center gap-1.5 rounded-full bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-60"
      >
        <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
        {saving ? "Saving..." : "Save to My Trips"}
      </button>
      <button
        type="button"
        onClick={handleCopy}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
      >
        {copied ? (
          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
        ) : (
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        {copied ? "Link Copied" : "Copy Share Link"}
      </button>
      <button
        type="button"
        onClick={handleWhatsApp}
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-4 py-2 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
      >
        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
        Share on WhatsApp
      </button>
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/20 px-4 py-2 text-xs font-medium text-[#F5F3EC] hover:border-[#E9B86A]"
      >
        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
        Export PDF
      </button>
      {savedNotice && <span className="text-xs text-[#E9B86A]">{savedNotice}</span>}
    </div>
  );
}
