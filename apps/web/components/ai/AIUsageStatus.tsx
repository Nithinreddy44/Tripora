import React from "react";
import { AlertCircle, CheckCircle2, Cpu } from "lucide-react";
import type { AIHealthStatus } from "@tripora/shared-types";

export function AIUsageStatus({ health }: { health: AIHealthStatus | null }) {
  if (!health) return null;

  if (!health.ai_enabled) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-red-400/35 bg-red-950/35 px-3 py-1 text-[11px] text-red-200">
        <AlertCircle className="h-3.5 w-3.5 text-red-400" aria-hidden="true" />
        AI Assistant disabled by administrator
      </div>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2 rounded-full border border-[#E9B86A]/30 bg-[#102B26]/85 px-3 py-1 text-[11px] text-[#E9B86A]">
      {health.llm_configured ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
      ) : (
        <Cpu className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
      )}
      <span>
        {health.llm_configured
          ? `${health.provider} (${health.model})`
          : "Catalog RAG Grounded Mode (No external LLM key configured)"}
      </span>
      <span className="text-[#A8B8B0]">· {health.knowledge_chunks_indexed} verified chunks</span>
    </div>
  );
}
