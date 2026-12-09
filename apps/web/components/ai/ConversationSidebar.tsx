"use client";

import React from "react";
import { MessageSquare, Plus, Trash2 } from "lucide-react";
import type { AIConversationSummary } from "@tripora/shared-types";

interface ConversationSidebarProps {
  conversations: AIConversationSummary[];
  activeId: string | null;
  signedIn: boolean;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onDelete: (id: string) => void;
}

export function ConversationSidebar({
  conversations,
  activeId,
  signedIn,
  onSelect,
  onNewChat,
  onDelete,
}: ConversationSidebarProps) {
  return (
    <aside className="flex h-full flex-col rounded-3xl border border-[#F5F3EC]/12 bg-[#0b1f1a]/90 p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-xs font-semibold uppercase tracking-wider text-[#A8B8B0]">
          Conversations
        </h2>
        <button
          type="button"
          onClick={onNewChat}
          className="inline-flex items-center gap-1 rounded-full bg-[#E9B86A] px-3 py-1 text-xs font-semibold text-[#071411] hover:bg-[#f0c67e]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> New
        </button>
      </div>

      {!signedIn ? (
        <div className="rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/60 p-3 text-xs text-[#A8B8B0]">
          Sign in to automatically persist and revisit your AI travel conversations across sessions.
        </div>
      ) : conversations.length === 0 ? (
        <div className="rounded-2xl border border-[#F5F3EC]/10 bg-[#102B26]/60 p-3 text-xs text-[#A8B8B0]">
          No saved conversations yet. Start asking about destinations, pacing, or attractions.
        </div>
      ) : (
        <ul className="space-y-1.5 overflow-y-auto pr-1 flex-1">
          {conversations.map((conv) => {
            const isActive = conv.id === activeId;
            return (
              <li
                key={conv.id}
                className={`group flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs transition-colors ${
                  isActive
                    ? "bg-[#E9B86A]/18 text-[#E9B86A] border border-[#E9B86A]/40"
                    : "text-[#F5F3EC]/85 hover:bg-[#102B26] border border-transparent"
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelect(conv.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                >
                  <MessageSquare className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate font-medium">{conv.title}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(conv.id)}
                  aria-label={`Delete conversation ${conv.title}`}
                  className="rounded p-1 text-[#A8B8B0] opacity-70 hover:bg-red-500/20 hover:text-red-300 hover:opacity-100"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}
