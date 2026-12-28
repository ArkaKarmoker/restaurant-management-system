import React from "react";
import clsx from "clsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";

export interface RowActionButtonProps {
  /** Short tooltip text shown on hover/focus (e.g. "View", "Edit", "Delete"). */
  label: string;
  /** Accessible name for screen readers and tests; defaults to `label`. */
  ariaLabel?: string;
  variant?: "default" | "danger";
  side?: "top" | "bottom" | "left" | "right";
  disabled?: boolean;
  onClick?: React.MouseEventHandler<HTMLButtonElement>;
  className?: string;
  children: React.ReactNode;
}

export const RowActionButton: React.FC<RowActionButtonProps> = ({
  label,
  ariaLabel,
  variant = "default",
  side = "top",
  disabled = false,
  onClick,
  className,
  children,
}) => {
  const button = (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={ariaLabel ?? label}
      className={clsx(
        "inline-flex h-8 w-8 items-center justify-center rounded-lg border transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40",
        variant === "danger"
          ? clsx("border-rose-200 bg-rose-50 text-rose-700", !disabled && "hover:bg-rose-100")
          : clsx("border-slate-200 bg-white text-slate-700", !disabled && "hover:bg-slate-100"),
        disabled && "cursor-not-allowed opacity-40",
        className
      )}
    >
      {children}
    </button>
  );

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        {disabled ? <span className="inline-flex">{button}</span> : button}
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
};
