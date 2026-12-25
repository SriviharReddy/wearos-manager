import React from "react";
import { clsx } from "clsx";
import { Loader2 } from "lucide-react";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "danger" | "outline" | "ghost";
  size?: "sm" | "md" | "lg" | "icon";
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button: React.FC<ButtonProps> = ({
  children,
  variant = "primary",
  size = "md",
  type = "button",
  isLoading = false,
  leftIcon,
  rightIcon,
  className,
  disabled,
  ...props
}) => {
  const baseStyles =
    "inline-flex items-center justify-center font-medium rounded-xl transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-white/15 disabled:opacity-50 disabled:cursor-not-allowed select-none whitespace-nowrap";

  const variantStyles = {
    primary:
      "bg-zinc-100 hover:bg-white text-zinc-950 font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_1px_2px_rgba(0,0,0,0.4)] active:scale-[0.98]",
    secondary:
      "bg-surface-elevated hover:bg-surface-hover text-zinc-200 border border-line hover:border-line-strong hover:text-white shadow-control active:scale-[0.98]",
    danger:
      "bg-rose-500/[0.12] hover:bg-rose-500/[0.2] text-rose-300 border border-rose-500/[0.25] hover:border-rose-500/[0.4] hover:text-rose-200 active:scale-[0.98]",
    outline:
      "bg-transparent hover:bg-white/[0.05] text-zinc-300 hover:text-white border border-line hover:border-line-strong active:scale-[0.98]",
    ghost: "bg-transparent hover:bg-white/[0.06] text-zinc-400 hover:text-zinc-100",
  };

  const sizeStyles = {
    sm: "text-xs px-3 py-1.5 gap-1.5 rounded-[10px]",
    md: "text-xs px-3.5 py-2 gap-2",
    lg: "text-sm px-5 py-2.5 gap-2.5",
    icon: "p-2 rounded-[10px]",
  };

  return (
    <button
      type={type}
      className={clsx(baseStyles, variantStyles[variant], sizeStyles[size], className)}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin text-current" /> : leftIcon}
      {children}
      {!isLoading && rightIcon}
    </button>
  );
};
