import React from "react";

interface SectionHeadingProps {
  eyebrow?: string;
  title: string;
  accentWord?: string;
  subtitle?: string;
  action?: React.ReactNode;
}

export function SectionHeading({
  eyebrow,
  title,
  accentWord,
  subtitle,
  action,
}: SectionHeadingProps) {
  return (
    <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E9B86A]">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-2 font-heading text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F3EC]">
          {title}{" "}
          {accentWord && (
            <span className="font-editorial italic font-normal text-[#E9B86A]">
              {accentWord}
            </span>
          )}
        </h2>
        {subtitle && (
          <p className="mt-2.5 text-sm sm:text-base text-[#A8B8B0] leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
