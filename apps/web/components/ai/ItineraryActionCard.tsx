"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarCheck, CheckCircle2, ExternalLink, Loader2, Sparkles } from "lucide-react";
import type { PlannerActionProposal } from "@tripora/shared-types";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

interface ItineraryActionCardProps {
  proposal: PlannerActionProposal;
  conversationId?: string;
  messageId?: string;
  onActionApplied?: (tripId: string) => void;
}

export function ItineraryActionCard({
  proposal,
  conversationId,
  messageId,
  onActionApplied,
}: ItineraryActionCardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [confirmedResult, setConfirmedResult] = useState<{
    message: string;
    redirect_url?: string | null;
    trip_id?: string | null;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    if (!user) {
      router.push("/login?next=/assistant");
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await api.post<{
        executed: boolean;
        status: string;
        message: string;
        trip_id?: string | null;
        redirect_url?: string | null;
      }>("/ai/actions/confirm", {
        conversation_id: conversationId || undefined,
        message_id: messageId || undefined,
        action: proposal,
        confirmed: true,
      });
      setConfirmedResult(res);
      if (res.trip_id) onActionApplied?.(res.trip_id);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not execute planner action.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-2xl border border-[#E9B86A]/40 bg-[#102B26]/85 p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <Sparkles className="h-4 w-4 text-[#E9B86A] mt-0.5 shrink-0" aria-hidden="true" />
        <div className="space-y-1 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#E9B86A]">
            Proposed Trip Planner Action · {proposal.action_type.replace("_", " ")}
          </p>
          <p className="text-xs font-medium text-[#F5F3EC]">{proposal.summary}</p>
        </div>
      </div>

      {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

      {confirmedResult ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-400/35 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {confirmedResult.message}
          </span>
          {confirmedResult.redirect_url && (
            <Link
              href={confirmedResult.redirect_url}
              className="inline-flex items-center gap-1 rounded-lg bg-[#E9B86A] px-3 py-1.5 font-semibold text-[#071411]"
            >
              Open Itinerary <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConfirm()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E9B86A] px-4 py-2 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e] disabled:opacity-50"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <CalendarCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            {busy ? "Applying..." : "Confirm & Save Itinerary"}
          </button>
          {proposal.destination_slug && (
            <Link
              href={`/plan-trip?destination=${proposal.destination_slug}`}
              className="rounded-lg border border-[#F5F3EC]/20 px-3 py-2 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
            >
              Customize in Planner
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
