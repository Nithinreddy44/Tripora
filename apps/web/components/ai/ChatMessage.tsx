"use client";

import React, { useState } from "react";
import { Check, Copy, DollarSign, RefreshCw, ShieldAlert } from "lucide-react";
import type {
  AIAttractionRef,
  AIBudgetEstimateSummary,
  AIDestinationRef,
  AIServiceRef,
  AISourceCitation,
  PlannerActionProposal,
} from "@tripora/shared-types";
import { DestinationRecommendationCard } from "./DestinationRecommendationCard";
import { AttractionRecommendationCard } from "./AttractionRecommendationCard";
import { SourceCitationList } from "./SourceCitationList";
import { ItineraryActionCard } from "./ItineraryActionCard";

export interface UIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  response_type?: string;
  provider?: string;
  model?: string;
  llm_configured?: boolean;
  confidence?: string;
  freshness_note?: string | null;
  destinations?: AIDestinationRef[];
  attractions?: AIAttractionRef[];
  service_recommendations?: AIServiceRef[];
  budget_estimate?: AIBudgetEstimateSummary | null;
  sources?: AISourceCitation[];
  follow_up_questions?: string[];
  proposed_action?: PlannerActionProposal | null;
  error?: boolean;
}

interface ChatMessageProps {
  message: UIChatMessage;
  conversationId?: string | null;
  isLatestAssistant?: boolean;
  onFollowUp?: (prompt: string) => void;
  onRegenerate?: () => void;
  onRetry?: () => void;
  onActionApplied?: (tripId: string) => void;
}

export function ChatMessage({
  message,
  conversationId,
  isLatestAssistant,
  onFollowUp,
  onRegenerate,
  onRetry,
  onActionApplied,
}: ChatMessageProps) {
  const [copied, setCopied] = useState(false);

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  if (message.role === "user") {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl bg-[#E9B86A] px-4 py-3 text-sm font-medium text-[#071411] shadow-sm">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex justify-start">
      <div className="w-full max-w-[94%] rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/90 p-4 text-sm text-[#F5F3EC] space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#A8B8B0]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#071411]/70 px-2 py-0.5 font-semibold uppercase tracking-wider text-[#E9B86A]">
              {message.response_type?.replace(/_/g, " ") || "assistant"}
            </span>
            {message.confidence && (
              <span className="capitalize">Confidence: {message.confidence}</span>
            )}
            {message.provider && (
              <span>
                · {message.provider}
                {message.model ? ` (${message.model})` : ""}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void copyText()}
              className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[#F5F3EC]/10 hover:text-[#F5F3EC]"
              aria-label="Copy response"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
            {isLatestAssistant && onRegenerate && (
              <button
                type="button"
                onClick={onRegenerate}
                className="inline-flex items-center gap-1 rounded px-2 py-0.5 hover:bg-[#F5F3EC]/10 hover:text-[#F5F3EC]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Regenerate
              </button>
            )}
          </div>
        </div>

        <p className="whitespace-pre-line leading-relaxed text-[#F5F3EC]/95">{message.content}</p>

        {message.error && onRetry && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-red-400/30 bg-red-950/35 px-3 py-2 text-xs text-red-200">
            <span className="inline-flex items-center gap-1.5">
              <ShieldAlert className="h-4 w-4 text-red-400 shrink-0" aria-hidden="true" />
              Request encountered an issue. You can retry safely.
            </span>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-lg bg-red-400/20 px-2.5 py-1 font-semibold hover:bg-red-400/30"
            >
              Retry
            </button>
          </div>
        )}

        {message.budget_estimate && (
          <div className="rounded-2xl border border-[#1D7162]/45 bg-[#0b1f1a] p-3.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#E9B86A]">
                <DollarSign className="h-3.5 w-3.5" aria-hidden="true" />
                {message.budget_estimate.destination_name} ·{" "}
                {message.budget_estimate.days}d ({message.budget_estimate.travelers} traveler
                {message.budget_estimate.travelers === 1 ? "" : "s"},{" "}
                {message.budget_estimate.budget_tier})
              </span>
              {message.budget_estimate.estimated_total_usd != null && (
                <span className="font-bold text-[#F5F3EC]">
                  ~${message.budget_estimate.estimated_total_usd.toFixed(0)}{" "}
                  {message.budget_estimate.currency_code} est.
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#A8B8B0]">
              Confirmed attraction entry fees in catalog: $
              {message.budget_estimate.confirmed_entry_fees_usd.toFixed(2)} USD.{" "}
              {message.budget_estimate.disclaimer}
            </p>
          </div>
        )}

        {message.destinations && message.destinations.length > 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {message.destinations.map((dest) => (
              <DestinationRecommendationCard key={dest.id} dest={dest} />
            ))}
          </div>
        )}

        {message.attractions && message.attractions.length > 0 && (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {message.attractions.map((attr) => (
              <AttractionRecommendationCard key={attr.id} attr={attr} />
            ))}
          </div>
        )}

        {message.service_recommendations && message.service_recommendations.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#E9B86A]">
              Connected Travel Services &amp; Estimates
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {message.service_recommendations.map((svc) => (
                <div
                  key={svc.id}
                  className="rounded-xl border border-[#F5F3EC]/15 bg-[#071411]/80 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] uppercase text-[#E9B86A]">{svc.provider_name}</span>
                    <span className="text-[10px] text-[#A8B8B0]">
                      {svc.availability_status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="font-semibold text-[#F5F3EC]">{svc.name}</p>
                  <p className="text-[11px] text-[#A8B8B0]">
                    {svc.price != null && svc.currency
                      ? `${svc.currency} ${svc.price.toFixed(2)} (${svc.pricing_is_estimate ? "est." : "live"})`
                      : "Discovery directory — verify pricing directly"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {message.proposed_action && (
          <ItineraryActionCard
            proposal={message.proposed_action}
            conversationId={conversationId || undefined}
            messageId={message.id}
            onActionApplied={onActionApplied}
          />
        )}

        {message.sources && message.sources.length > 0 ? (
          <SourceCitationList sources={message.sources} freshnessNote={message.freshness_note} />
        ) : (
          <p className="border-t border-[#F5F3EC]/10 pt-2 text-[11px] text-[#A8B8B0]">
            <strong className="text-[#F5F3EC]">Sources:</strong> Tripora verified destination &amp;
            attraction database
            {message.freshness_note ? ` · ${message.freshness_note}` : ""}
          </p>
        )}

        {message.follow_up_questions && message.follow_up_questions.length > 0 && onFollowUp && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {message.follow_up_questions.map((fq) => (
              <button
                key={fq}
                type="button"
                onClick={() => onFollowUp(fq)}
                className="rounded-full border border-[#F5F3EC]/15 bg-[#071411]/70 px-3 py-1 text-[11px] text-[#E9B86A] hover:border-[#E9B86A]/55"
              >
                {fq}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
