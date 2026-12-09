import React from "react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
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
    "inline-flex items-center justify-center gap-2 rounded-lg font-medium tracking-tight transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none active:scale-[0.99]";

  const variants = {
    primary:
      "bg-[#E9B86A] text-[#071411] hover:bg-[#f0c67e] hover:shadow-md hover:shadow-[#E9B86A]/15 active:bg-[#dca754]",
    secondary:
      "bg-[#102B26] text-[#F5F3EC] border border-[#F5F3EC]/20 hover:border-[#E9B86A]/60 hover:bg-[#15352f]",
    ghost: "bg-transparent text-[#F5F3EC] hover:bg-[#F5F3EC]/10",
    danger: "bg-red-600 text-white hover:bg-red-500 hover:shadow-md hover:shadow-red-900/30",
  };

  const sizes = {
    sm: "px-3.5 py-2 text-xs min-h-[36px]",
    md: "px-5 py-2.5 text-sm min-h-[42px]",
    lg: "px-6 py-3 text-sm min-h-[46px]",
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
      className={`inline-flex items-center justify-center rounded-lg border border-[#F5F3EC]/15 bg-[#0c1e1a] p-2.5 text-[#F5F3EC] transition-colors hover:border-[#E9B86A]/60 hover:text-[#E9B86A] cursor-pointer min-h-[40px] min-w-[40px] ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
