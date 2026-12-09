import React from "react";
import { Database, ExternalLink } from "lucide-react";
import type { AISourceCitation } from "@tripora/shared-types";

export function SourceCitationList({
  sources,
  freshnessNote,
}: {
  sources: AISourceCitation[];
  freshnessNote?: string | null;
}) {
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-3 border-t border-[#F5F3EC]/10 pt-2.5 space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[#A8B8B0]">
        <Database className="h-3.5 w-3.5 text-[#E9B86A]" aria-hidden="true" />
        <strong className="text-[#F5F3EC]">Sources:</strong>
        {sources.map((src) => (
          <span
            key={`${src.type}-${src.id}`}
            className="inline-flex items-center gap-1 rounded-full border border-[#F5F3EC]/15 bg-[#102B26]/80 px-2.5 py-0.5 text-[10px] text-[#F5F3EC]"
          >
            {src.name} ({src.type.replace("_", " ")})
            {src.source_url && (
              <a
                href={src.source_url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Open source for ${src.name}`}
                className="text-[#E9B86A] hover:underline"
              >
                <ExternalLink className="h-2.5 w-2.5" aria-hidden="true" />
              </a>
            )}
          </span>
        ))}
      </div>
      {freshnessNote && <p className="text-[10px] text-[#A8B8B0]/80">{freshnessNote}</p>}
    </div>
  );
}
