"use client";

import React from "react";
import { Search, X } from "lucide-react";

interface SearchInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onClear?: () => void;
}

export function SearchInput({
  id,
  label,
  value,
  onChange,
  onClear,
  className = "",
  ...props
}: SearchInputProps) {
  const generatedId = React.useId();
  const inputId = id ?? generatedId;

  return (
    <div className={`relative flex items-center rounded-lg border border-[#F5F3EC]/15 bg-[#0b1c18] transition-all duration-200 focus-within:border-[#1D7162] focus-within:ring-2 focus-within:ring-[#1D7162]/30 ${className}`}>
      <label htmlFor={inputId} className="visually-hidden">
        {label}
      </label>
      <Search className="pointer-events-none ml-3.5 h-4 w-4 text-[#A8B8B0] shrink-0" aria-hidden="true" />
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full bg-transparent px-3 py-2.5 text-sm text-[#F5F3EC] placeholder:text-[#A8B8B0]/65 focus:outline-none focus-visible:outline-none"
        {...props}
      />
      {value && (
        <button
          type="button"
          aria-label={`Clear ${label.toLowerCase()}`}
          onClick={() => {
            onChange("");
            onClear?.();
          }}
          className="mr-2 rounded-md p-1 text-[#A8B8B0] hover:bg-[#F5F3EC]/10 hover:text-[#F5F3EC]"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
