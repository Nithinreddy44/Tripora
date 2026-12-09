import React from "react";
import { Sparkles } from "lucide-react";

export function AIResponseLoader() {
  return (
    <div
      className="flex items-start gap-3 rounded-2xl border border-[#F5F3EC]/12 bg-[#102B26]/80 px-4 py-3 text-xs text-[#A8B8B0]"
      role="status"
      aria-live="polite"
    >
      <Sparkles className="h-4 w-4 text-[#E9B86A] animate-pulse shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-2 flex-1">
        <p className="font-medium text-[#F5F3EC]">
          Searching verified Tripora records & crafting grounded guidance…
        </p>
        <div className="h-2 w-3/4 rounded bg-[#F5F3EC]/10 animate-pulse" />
        <div className="h-2 w-1/2 rounded bg-[#F5F3EC]/10 animate-pulse" />
      </div>
    </div>
  );
}
