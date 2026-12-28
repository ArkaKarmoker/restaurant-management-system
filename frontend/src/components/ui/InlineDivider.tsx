import React from "react";
import clsx from "clsx";

interface InlineDividerProps {
  /** Color tone matched to the surrounding surface or badge. */
  tone?: "light" | "dark" | "amber" | "emerald";
  /** Vertical height aligned with surrounding typography. */
  size?: "xs" | "sm" | "md";
  /** Add symmetric horizontal margin when rendered inline inside flowing text. */
  spaced?: boolean;
  className?: string;
}

const TONE_CLASSES: Record<NonNullable<InlineDividerProps["tone"]>, string> = {
  light: "bg-slate-300",
  dark: "bg-white/30",
  amber: "bg-amber-300",
  emerald: "bg-emerald-300",
};

const SIZE_CLASSES: Record<NonNullable<InlineDividerProps["size"]>, string> = {
  xs: "h-2.5",
  sm: "h-3",
  md: "h-3.5",
};

/**
 * Crisp 1px vertical hairline divider (shadcn/ui Separator pattern) for inline metadata.
 * Stays sharp across all font weights, centers cleanly, and is hidden from screen readers.
 */
export const InlineDivider: React.FC<InlineDividerProps> = ({
  tone = "light",
  size = "sm",
  spaced = false,
  className,
}) => (
  <span
    role="presentation"
    aria-hidden="true"
    className={clsx(
      "inline-block w-px shrink-0 rounded-full align-middle",
      TONE_CLASSES[tone],
      SIZE_CLASSES[size],
      spaced && "mx-2",
      className
    )}
  />
);
