import React from "react";

interface ResponsiveContainerProps {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "section";
}

export function ResponsiveContainer({
  children,
  className = "",
  as: Tag = "div",
}: ResponsiveContainerProps) {
  return (
    <Tag className={`mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8 ${className}`}>
      {children}
    </Tag>
  );
}
