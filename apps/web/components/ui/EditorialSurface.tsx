import React from "react";

type SurfaceVariant = "midnight" | "forest" | "ivory" | "ocean";

const VARIANT_CLASSES: Record<SurfaceVariant, string> = {
  midnight: "bg-[#071411] text-[#F5F3EC]",
  forest: "bg-[#102B26] text-[#F5F3EC]",
  ivory: "tripora-ivory-surface bg-[#F5F3EC] text-[#071411]",
  ocean: "bg-gradient-to-b from-[#173B55] to-[#071411] text-[#F5F3EC]",
};

export function EditorialSection({
  variant = "midnight",
  className = "",
  id,
  children,
}: {
  variant?: SurfaceVariant;
  className?: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className={`${VARIANT_CLASSES[variant]} ${className}`}>
      <div className="mx-auto max-w-[1360px] px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
        {children}
      </div>
    </section>
  );
}

export function StatPill({
  label,
  value,
  tone = "dark",
}: {
  label: string;
  value: string;
  tone?: "dark" | "ivory";
}) {
  return (
    <div
      className={`rounded-2xl px-4 py-3 ${
        tone === "ivory"
          ? "bg-white border border-[#102B26]/12 text-[#071411]"
          : "bg-[#102B26]/80 border border-[#F5F3EC]/12 text-[#F5F3EC]"
      }`}
    >
      <p className={`text-[11px] uppercase tracking-wider ${tone === "ivory" ? "text-[#475569]" : "text-[#A7B7B0]"}`}>
        {label}
      </p>
      <p className="mt-0.5 font-heading text-base font-bold">{value}</p>
    </div>
  );
}
