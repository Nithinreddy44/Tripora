"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ChevronDown, History, MapPin, MessageSquarePlus, Sparkles, Trash2, X } from "lucide-react";
import { DestinationMap } from "@/components/maps/DestinationMap";
import type {
  AIChatResponse,
  AIConversationSummary,
  AIHealthStatus,
  DestinationSummary,
} from "@tripora/shared-types";
import { api } from "@/lib/api";
import { trackEvent } from "@/lib/analytics";
import { useAuth } from "@/lib/auth-context";
import { AIResponseLoader } from "./AIResponseLoader";
import { AIUsageStatus } from "./AIUsageStatus";
import { ChatComposer } from "./ChatComposer";
import { ChatMessage, type UIChatMessage } from "./ChatMessage";
import { ConversationSidebar } from "./ConversationSidebar";
import { SuggestedPrompts } from "./SuggestedPrompts";

interface ConversationDetailResponse {
  id: string;
  title: string;
  messages: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    response_type?: string;
    provider?: string;
    model?: string;
    confidence?: string;
    sources?: AIChatResponse["sources"];
    structured?: Partial<AIChatResponse> | null;
  }>;
}

const FALLBACK_PROMPTS = [
  "What are the best places to visit in Rameswaram?",
  "Create a two-day Rameswaram itinerary with a balanced pace.",
  "What is the best time to visit Kyoto?",
  "Suggest budget-friendly destinations for a family vacation.",
  "Compare Rameswaram and Jaipur.",
];

export function AIChatInterface() {
  const searchParams = useSearchParams();
  const { user } = useAuth();

  const initialDestSlug = searchParams.get("destination") || "";
  const initialTripId = searchParams.get("tripId") || "";
  const initialPrompt = searchParams.get("prompt") || "";

  const [destinationSlug, setDestinationSlug] = useState(initialDestSlug);
  const [tripId, setTripId] = useState(initialTripId);
  const [destinations, setDestinations] = useState<DestinationSummary[]>([]);
  const [health, setHealth] = useState<AIHealthStatus | null>(null);
  const [suggestions, setSuggestions] = useState<string[]>(FALLBACK_PROMPTS);

  const [conversations, setConversations] = useState<AIConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<UIChatMessage[]>([]);

  const [input, setInput] = useState(initialPrompt);
  const [loading, setLoading] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showMapPreview, setShowMapPreview] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (messages.length === 0 && !loading) return;
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, [messages, loading]);

  const loadConversations = useCallback(async () => {
    if (!user) {
      setConversations([]);
      return;
    }
    try {
      const res = await api.get<{ conversations: AIConversationSummary[] }>(
        "/ai/conversations?limit=25"
      );
      setConversations(res.conversations || []);
    } catch {
      // Ignore unauthorized or network blip
    }
  }, [user]);

  useEffect(() => {
    void api
      .get<DestinationSummary[]>("/destinations")
      .then(setDestinations)
      .catch(() => setDestinations([]));

    void api
      .get<AIHealthStatus>("/ai/health")
      .then(setHealth)
      .catch(() => setHealth(null));
  }, []);

  useEffect(() => {
    const query = destinationSlug
      ? `/ai/suggestions?destination_slug=${encodeURIComponent(destinationSlug)}`
      : "/ai/suggestions";
    void api
      .get<{ prompts: string[] }>(query)
      .then((res) => {
        if (res.prompts?.length) setSuggestions(res.prompts);
      })
      .catch(() => setSuggestions(FALLBACK_PROMPTS));
  }, [destinationSlug]);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  const handleSelectConversation = async (convId: string) => {
    setMobileSidebarOpen(false);
    try {
      const detail = await api.get<ConversationDetailResponse>(`/ai/conversations/${convId}`);
      setActiveConvId(detail.id);
      setMessages(
        detail.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          response_type: m.structured?.response_type || m.response_type,
          provider: m.structured?.provider || m.provider,
          model: m.structured?.model || m.model,
          llm_configured: m.structured?.llm_configured,
          confidence: m.structured?.confidence || m.confidence,
          freshness_note: m.structured?.freshness_note,
          destinations: m.structured?.destinations,
          attractions: m.structured?.attractions,
          budget_estimate: m.structured?.budget_estimate,
          sources: m.structured?.sources || m.sources,
          follow_up_questions: m.structured?.follow_up_questions,
          proposed_action: m.structured?.proposed_action,
        }))
      );
    } catch {
      // Ignore failed load
    }
  };

  const startNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setLastFailedPrompt(null);
    setConfirmClearOpen(false);
    setMobileSidebarOpen(false);
  };

  const handleDeleteConversation = async (convId: string) => {
    try {
      await api.delete(`/ai/conversations/${convId}`);
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConvId === convId) {
        startNewChat();
      }
    } catch {
      // Ignore error
    }
  };

  const sendMessage = async (textOverride?: string) => {
    const prompt = (textOverride ?? input).trim();
    if (!prompt || loading) return;

    const userMsg: UIChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: prompt,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!textOverride) setInput("");
    setLoading(true);
    setLastFailedPrompt(null);
    trackEvent("ai_question", {
      destination: destinationSlug || "global",
      prompt_length: prompt.length,
    });

    try {
      const res = await api.post<AIChatResponse>("/ai/chat", {
        message: prompt,
        conversation_id: user && activeConvId ? activeConvId : undefined,
        destination_slug: destinationSlug || undefined,
        trip_id: tripId || undefined,
        stream: false,
      });
      if (user) {
        setActiveConvId(res.conversation_id);
        void loadConversations();
      }
      setMessages((prev) => [
        ...prev,
        {
          id: res.message_id || `assistant-${Date.now()}`,
          role: "assistant",
          content: res.answer,
          response_type: res.response_type,
          provider: res.provider,
          model: res.model,
          llm_configured: res.llm_configured,
          confidence: res.confidence,
          freshness_note: res.freshness_note,
          destinations: res.destinations,
          attractions: res.attractions,
          service_recommendations: res.service_recommendations,
          budget_estimate: res.budget_estimate,
          sources: res.sources,
          follow_up_questions: res.follow_up_questions,
          proposed_action: res.proposed_action,
        },
      ]);
    } catch (err: unknown) {
      setLastFailedPrompt(prompt);
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content:
            err instanceof Error
              ? err.message
              : "Could not complete request. Please try again or browse destinations directly.",
          response_type: "insufficient_information",
          confidence: "low",
          error: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleRegenerate = async () => {
    if (!user || !activeConvId || loading) return;
    setLoading(true);
    try {
      const res = await api.post<AIChatResponse>(
        `/ai/conversations/${activeConvId}/regenerate`,
        {}
      );
      setMessages((prev) => {
        const idx = [...prev].reverse().findIndex((m) => m.role === "assistant");
        if (idx === -1) return prev;
        const targetIndex = prev.length - 1 - idx;
        const updated = [...prev];
        updated[targetIndex] = {
          id: res.message_id || `assistant-${Date.now()}`,
          role: "assistant",
          content: res.answer,
          response_type: res.response_type,
          provider: res.provider,
          model: res.model,
          llm_configured: res.llm_configured,
          confidence: res.confidence,
          freshness_note: res.freshness_note,
          destinations: res.destinations,
          attractions: res.attractions,
          service_recommendations: res.service_recommendations,
          budget_estimate: res.budget_estimate,
          sources: res.sources,
          follow_up_questions: res.follow_up_questions,
          proposed_action: res.proposed_action,
        };
        return updated;
      });
    } catch {
      // Ignore error
    } finally {
      setLoading(false);
    }
  };

  const lastAssistantId = [...messages].reverse().find((m) => m.role === "assistant")?.id;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Grounded Travel Intelligence
          </span>
          <h1 className="mt-1 font-heading text-3xl font-bold text-[#F5F3EC]">
            Tripora AI Travel Assistant
          </h1>
          <p className="mt-1 text-sm text-[#A8B8B0]">
            Ask for verified destination guidance, Rameswaram pilgrimage & island stops, itinerary
            proposals, or budget context backed by Tripora&apos;s knowledge catalog.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AIUsageStatus health={health} />
          <button
            type="button"
            onClick={() => setMobileSidebarOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#F5F3EC]/15 bg-[#102B26] px-3 py-1.5 text-xs font-medium text-[#F5F3EC] lg:hidden"
          >
            <History className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
            History ({conversations.length})
          </button>
        </div>
      </div>

      {mobileSidebarOpen && (
        <div className="mb-4 lg:hidden">
          <div className="flex justify-end mb-2">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(false)}
              className="inline-flex items-center gap-1 text-xs text-[#A8B8B0]"
            >
              <X className="h-3.5 w-3.5" /> Close History
            </button>
          </div>
          <ConversationSidebar
            conversations={conversations}
            activeId={activeConvId}
            signedIn={Boolean(user)}
            onSelect={(id) => void handleSelectConversation(id)}
            onNewChat={startNewChat}
            onDelete={(id) => void handleDeleteConversation(id)}
          />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[270px_1fr]">
        <div className="hidden lg:block lg:h-[680px]">
          <ConversationSidebar
            conversations={conversations}
            activeId={activeConvId}
            signedIn={Boolean(user)}
            onSelect={(id) => void handleSelectConversation(id)}
            onNewChat={startNewChat}
            onDelete={(id) => void handleDeleteConversation(id)}
          />
        </div>

        <section
          aria-label="Tripora AI Chat Workspace"
          className="flex min-h-[620px] lg:h-[680px] flex-col rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a]/90 p-4 sm:p-6"
        >
          {/* Context bar */}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#F5F3EC]/10 pb-3">
            <div className="flex w-full sm:w-auto flex-wrap items-center gap-2 min-w-0">
              <label htmlFor="ai-dest-context" className="text-xs font-medium text-[#A8B8B0] shrink-0">
                Context:
              </label>
              <div className="relative min-w-0 flex-1 sm:flex-none">
                <select
                  id="ai-dest-context"
                  value={destinationSlug}
                  onChange={(e) => setDestinationSlug(e.target.value)}
                  className="h-9 w-full sm:w-auto appearance-none rounded-xl border border-[#F5F3EC]/15 bg-[#071411] pl-3 pr-9 text-xs text-[#F5F3EC] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/60 cursor-pointer"
                >
                  <option value="">All Global Destinations</option>
                  {destinations.map((d) => (
                    <option key={d.id} value={d.slug}>
                      {d.name}, {d.country_name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#A8B8B0]" aria-hidden="true" />
              </div>
              {tripId && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E9B86A]/40 bg-[#E9B86A]/10 px-2.5 py-1 text-[11px] text-[#E9B86A]">
                  Linked Trip
                  <button
                    type="button"
                    onClick={() => setTripId("")}
                    aria-label="Unlink trip context"
                    className="hover:text-[#F5F3EC]"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {(messages.some((m) => (m.destinations?.length ?? 0) > 0) || destinationSlug) && (
                <button
                  type="button"
                  onClick={() => setShowMapPreview((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 px-3 py-1 text-[11px] text-[#F5F3EC] hover:border-[#E9B86A]"
                >
                  <MapPin className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
                  {showMapPreview ? "Hide Map" : "Map Preview"}
                </button>
              )}
              <Link
                href="/plan-trip"
                className="text-xs font-medium text-[#E9B86A] hover:underline"
              >
                Open Smart Trip Planner →
              </Link>
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 px-2.5 py-1 text-xs text-[#A8B8B0] hover:text-[#F5F3EC]"
                >
                  <Trash2 className="h-3 w-3" aria-hidden="true" />
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={startNewChat}
                className="inline-flex items-center gap-1 rounded-lg border border-[#F5F3EC]/15 px-2.5 py-1 text-xs text-[#F5F3EC] hover:border-[#E9B86A]"
              >
                <MessageSquarePlus className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
                New Chat
              </button>
            </div>
          </div>

          {confirmClearOpen && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E9B86A]/40 bg-[#102B26] px-3.5 py-2.5 text-xs">
              <span className="text-[#F5F3EC]">Start a fresh chat view?</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmClearOpen(false)}
                  className="rounded-lg border border-[#F5F3EC]/20 px-2.5 py-1 text-[#A8B8B0]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={startNewChat}
                  className="rounded-lg bg-[#E9B86A] px-2.5 py-1 font-semibold text-[#071411]"
                >
                  Confirm Clear
                </button>
              </div>
            </div>
          )}

          {/* Chat Thread */}
          {showMapPreview && (() => {
            const latestWithDest = [...messages]
              .reverse()
              .find((m) => m.destinations && m.destinations.length > 0);
            const targetSlugs = (latestWithDest?.destinations ?? []).map((d) => d.slug);
            const matchedDests = destinations.filter(
              (d) => targetSlugs.includes(d.slug) || d.slug === destinationSlug
            );
            const markers = matchedDests.map((d) => ({
              id: d.id,
              name: d.name,
              latitude: d.latitude,
              longitude: d.longitude,
              subtitle: d.country_name,
            }));
            if (markers.length === 0) return null;
            return (
              <div className="mb-4 rounded-2xl overflow-hidden border border-[#F5F3EC]/15">
                <DestinationMap
                  centerLat={markers[0].latitude}
                  centerLon={markers[0].longitude}
                  zoom={markers.length > 1 ? 3 : 9}
                  heightClass="h-[210px]"
                  markers={markers}
                />
              </div>
            );
          })()}
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto space-y-4 pr-1 mb-4">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center space-y-6 py-6">
                <div className="max-w-xl space-y-2">
                  <p className="font-heading text-xl font-semibold text-[#F5F3EC]">
                    Plan smarter with verified destination knowledge.
                  </p>
                  <p className="text-sm text-[#A8B8B0]">
                    Every recommendation cites Tripora&apos;s curated records, highlights
                    unverified hours or fees transparently, and lets you confirm itinerary actions
                    before anything is saved to your trips.
                  </p>
                </div>
                <SuggestedPrompts
                  prompts={suggestions}
                  onSelect={(p) => void sendMessage(p)}
                  disabled={loading || health?.ai_enabled === false}
                />
              </div>
            ) : (
              messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  conversationId={activeConvId}
                  isLatestAssistant={msg.id === lastAssistantId}
                  onFollowUp={(p) => void sendMessage(p)}
                  onRegenerate={user && activeConvId ? () => void handleRegenerate() : undefined}
                  onRetry={
                    msg.error && lastFailedPrompt
                      ? () => void sendMessage(lastFailedPrompt)
                      : undefined
                  }
                />
              ))
            )}
            {loading && <AIResponseLoader />}
          </div>

          <ChatComposer
            value={input}
            onChange={setInput}
            onSubmit={() => void sendMessage()}
            disabled={loading || health?.ai_enabled === false}
          />
        </section>
      </div>
    </div>
  );
}
