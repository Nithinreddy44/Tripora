"use client";

import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Flag, ShieldCheck } from "lucide-react";
import type { DataQualitySummary } from "@tripora/shared-types";
import { api } from "@/lib/api";

interface TourismQualityPanelProps {
  targetType: "destination" | "attraction";
  targetId: string;
  quality?: DataQualitySummary | null;
  officialWebsiteUrl?: string | null;
  sourceName?: string | null;
}

export function TourismQualityPanel({
  targetType,
  targetId,
  quality,
  officialWebsiteUrl,
  sourceName,
}: TourismQualityPanelProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 5) {
      setErrorMsg("Please describe the issue in at least 5 characters.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api.post("/destinations/report-issue", {
        target_type: targetType,
        target_id: targetId,
        reason: reason.trim(),
      });
      setSubmittedMsg("Thank you — your correction report has been queued for editorial review.");
      setReason("");
      setReportOpen(false);
    } catch {
      setErrorMsg("Unable to submit report right now. Please try again later.");
    } finally {
      setSubmitting(false);
    }
  };

  const score = quality?.score ?? null;
  const isVerified = quality?.verification_status === "verified";

  return (
    <div className="rounded-2xl border border-[#F5F3EC]/12 bg-[#0b1f1a] p-5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {isVerified ? (
            <ShieldCheck className="h-4 w-4 text-[#1D7162]" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-[#E9B86A]" aria-hidden="true" />
          )}
          <span className="font-semibold text-[#F5F3EC]">
            {isVerified ? "Source-Verified Tourism Record" : "Awaiting Full Verification"}
          </span>
        </div>
        {score !== null && (
          <span className="rounded-full border border-[#E9B86A]/40 bg-[#102B26] px-2.5 py-0.5 font-semibold text-[#E9B86A]">
            Quality {score}/100 (Grade {quality?.grade})
          </span>
        )}
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[#A8B8B0]">
        {sourceName && (
          <span>
            <strong className="text-[#F5F3EC]">Source:</strong> {sourceName}
          </span>
        )}
        {quality?.editorial_status && (
          <span>
            <strong className="text-[#F5F3EC]">Editorial status:</strong>{" "}
            <span className="capitalize">{quality.editorial_status.replace("_", " ")}</span>
          </span>
        )}
        {quality?.last_updated_at && (
          <span>
            <strong className="text-[#F5F3EC]">Updated:</strong>{" "}
            {new Date(quality.last_updated_at).toLocaleDateString()}
          </span>
        )}
        {officialWebsiteUrl && (
          <a
            href={officialWebsiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#E9B86A] underline hover:text-[#f0c67e]"
          >
            Official Tourism Reference ↗
          </a>
        )}
      </div>

      {quality && quality.missing_fields.length > 0 && (
        <p className="text-[11px] text-[#A8B8B0]">
          Fields awaiting verification:{" "}
          <span className="text-[#F5F3EC]/85">
            {quality.missing_fields.map((f) => f.replace(/_/g, " ")).join(", ")}
          </span>
          . Unverified fields are never fabricated.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button
          type="button"
          onClick={() => {
            setReportOpen((v) => !v);
            setSubmittedMsg(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5F3EC]/15 px-3 py-1.5 text-[11px] text-[#A8B8B0] hover:border-[#E9B86A] hover:text-[#F5F3EC] cursor-pointer"
        >
          <Flag className="h-3 w-3 text-[#E9B86A]" aria-hidden="true" />
          Report Incorrect Info
        </button>
        {submittedMsg && (
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            {submittedMsg}
          </span>
        )}
      </div>

      {reportOpen && (
        <form onSubmit={handleReport} className="space-y-2 pt-2 border-t border-[#F5F3EC]/10">
          <textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            rows={2}
            placeholder="Describe what needs correction (timings, entry fee, location, closure, etc.)..."
            className="w-full rounded-lg border border-[#F5F3EC]/15 bg-[#071411] px-3 py-2 text-xs text-[#F5F3EC] placeholder:text-[#A8B8B0]/60"
          />
          {errorMsg && <p className="text-[11px] text-rose-400">{errorMsg}</p>}
          <div className="flex items-center gap-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#E9B86A] px-3 py-1.5 text-[11px] font-semibold text-[#071411] disabled:opacity-60 cursor-pointer"
            >
              {submitting ? "Submitting..." : "Submit Correction"}
            </button>
            <button
              type="button"
              onClick={() => setReportOpen(false)}
              className="text-[11px] text-[#A8B8B0] hover:text-[#F5F3EC]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
