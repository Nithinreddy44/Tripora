"use client";

import React from "react";
import { Sparkles } from "lucide-react";

interface SuggestedPromptsProps {
  prompts: string[];
  onSelect: (prompt: string) => void;
  disabled?: boolean;
  label?: string;
}

export function SuggestedPrompts({
  prompts,
  onSelect,
  disabled,
  label = "Suggested Questions",
}: SuggestedPromptsProps) {
  if (!prompts.length) return null;

  return (
    <div className="space-y-2">
      <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#A8B8B0]">
        <Sparkles className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(prompt)}
            className="rounded-full border border-[#F5F3EC]/15 bg-[#102B26]/70 px-3.5 py-1.5 text-left text-xs text-[#F5F3EC] hover:border-[#E9B86A]/55 hover:bg-[#102B26] disabled:opacity-50 transition-colors"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  );
}
