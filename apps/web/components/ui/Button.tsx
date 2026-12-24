import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger";
  size?: "compact" | "sm" | "md" | "lg";
  loading?: boolean;
}

export function Button({
  variant = "primary",
  size = "md",
  loading = false,
  disabled,
  className = "",
  children,
  type = "button",
  ...props
}: ButtonProps) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition-all duration-150 motion-reduce:transition-none disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/70 focus-visible:ring-offset-2 focus-visible:ring-offset-[#071411]";

  const variants: Record<NonNullable<ButtonProps["variant"]>, string> = {
    primary:
      "bg-[#E9B86A] text-[#102B26] shadow-sm hover:bg-[#f0c67e] hover:shadow active:bg-[#dca754]",
    secondary:
      "bg-[#102B26] text-[#F5F3EC] border border-[#F5F3EC]/18 hover:border-[#E9B86A]/55 hover:bg-[#15352f]",
    outline:
      "bg-transparent text-[#F5F3EC] border border-[#F5F3EC]/20 hover:border-[#E9B86A]/55 hover:bg-[#E9B86A]/10",
    ghost:
      "bg-transparent text-[#F5F3EC] hover:bg-[#F5F3EC]/10",
    danger:
      "bg-red-600 text-white hover:bg-red-500 shadow-sm",
  };

  const sizes: Record<NonNullable<ButtonProps["size"]>, string> = {
    compact: "h-9 px-3.5 text-xs",
    sm: "h-10 px-4 text-xs",
    md: "h-[44px] px-5 text-sm",
    lg: "h-12 px-6 text-sm",
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <span
          aria-hidden="true"
          className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin"
        />
      ) : null}
      {children}
    </button>
  );
}

export function PrimaryButton(props: Omit<ButtonProps, "variant">) {
  return <Button variant="primary" {...props} />;
}

export function SecondaryButton(props: Omit<ButtonProps, "variant">) {
  return <Button variant="secondary" {...props} />;
}

interface FilterPillProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  active?: boolean;
}

export function FilterPill({
  active = false,
  className = "",
  children,
  type = "button",
  ...props
}: FilterPillProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={`inline-flex h-9 shrink-0 items-center justify-center rounded-full px-4 text-xs font-semibold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/70 ${
        active
          ? "bg-[#E9B86A] text-[#102B26] shadow-sm"
          : "border border-[#F5F3EC]/14 bg-[#0b1f1a]/80 text-[#A8B8B0] hover:border-[#E9B86A]/40 hover:bg-[#E9B86A]/15 hover:text-[#F5F3EC]"
      } ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
}

export function IconButton({
  label,
  className = "",
  children,
  type = "button",
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#F5F3EC]/18 bg-[#0c1e1a] text-[#F5F3EC] transition-colors duration-150 hover:border-[#E9B86A]/60 hover:bg-[#E9B86A]/10 hover:text-[#E9B86A] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E9B86A]/70 ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
