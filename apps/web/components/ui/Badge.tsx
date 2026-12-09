import React from "react";

interface BadgeProps {
  tone?: "neutral" | "gold" | "emerald" | "ocean";
  children: React.ReactNode;
  className?: string;
}

export function Badge({ tone = "neutral", children, className = "" }: BadgeProps) {
  const tones = {
    neutral: "border-[#F5F3EC]/15 bg-[#0c1e1a] text-[#A8B8B0]",
    gold: "border-[#E9B86A]/40 bg-[#102B26] text-[#E9B86A]",
    emerald: "border-[#1D7162]/50 bg-[#1D7162]/20 text-[#F5F3EC]",
    ocean: "border-[#173B55] bg-[#173B55]/60 text-[#F5F3EC]",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${tones[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
