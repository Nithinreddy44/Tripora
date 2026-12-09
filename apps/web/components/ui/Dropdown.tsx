"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export interface DropdownOption {
  value: string;
  label: string;
}

interface DropdownProps {
  label: string;
  value: string;
  options: DropdownOption[];
  onChange: (value: string) => void;
  className?: string;
}

export function Dropdown({
  label,
  value,
  options,
  onChange,
  className = "",
}: DropdownProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    const handleOutside = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("pointerdown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, []);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center justify-between gap-2 rounded-lg border border-[#F5F3EC]/18 bg-[#0b1c18] px-3.5 py-2 text-sm text-[#F5F3EC] hover:border-[#E9B86A]/55 w-full cursor-pointer"
      >
        <span>
          <span className="text-[#A8B8B0] mr-1.5">{label}:</span>
          <span className="font-medium">{current?.label}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-[#A8B8B0]" aria-hidden="true" />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute right-0 z-40 mt-1.5 min-w-[180px] overflow-hidden rounded-xl border border-[#F5F3EC]/15 bg-[#0b1f1a] shadow-2xl divide-y divide-[#F5F3EC]/8"
        >
          {options.map((opt) => (
            <li key={opt.value} role="option" aria-selected={opt.value === value}>
              <button
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full px-3.5 py-2.5 text-left text-xs font-medium transition-colors cursor-pointer ${
                  opt.value === value
                    ? "bg-[#102B26] text-[#E9B86A]"
                    : "text-[#F5F3EC] hover:bg-[#102B26]/70"
                }`}
              >
                {opt.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
