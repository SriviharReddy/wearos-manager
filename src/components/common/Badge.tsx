import React from "react";
import { clsx } from "clsx";

type BadgeVariant = "neutral" | "success" | "warning" | "danger" | "info";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  dot?: boolean;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-white/[0.06] text-zinc-300 border-white/[0.08]",
  success: "bg-emerald-500/[0.12] text-emerald-300 border-emerald-500/[0.22]",
  warning: "bg-amber-500/[0.12] text-amber-300 border-amber-500/[0.22]",
  danger: "bg-rose-500/[0.12] text-rose-300 border-rose-500/[0.22]",
  info: "bg-sky-500/[0.12] text-sky-300 border-sky-500/[0.22]",
};

const DOT_CLASSES: Record<BadgeVariant, string> = {
  neutral: "bg-zinc-400",
  success: "bg-emerald-400",
  warning: "bg-amber-400",
  danger: "bg-rose-400",
  info: "bg-sky-400",
};

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = "neutral",
  dot = false,
  className,
}) => {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium border tracking-wide whitespace-nowrap",
        VARIANT_CLASSES[variant],
        className
      )}
    >
      {dot && <span className={clsx("w-1.5 h-1.5 rounded-full shrink-0", DOT_CLASSES[variant])} />}
      {children}
    </span>
  );
};
