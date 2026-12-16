import React from "react";
import clsx from "clsx";
import { SaffronLogo } from "./SaffronLogo";

interface BrandMarkProps {
  subtitle?: string;
  inverted?: boolean;
  hideSubtitleOnMobile?: boolean;
  iconSize?: "sm" | "md";
}

/** Shared Saffron Lounge emblem + wordmark + subtitle lockup for headers and sidebars. */
export const BrandMark: React.FC<BrandMarkProps> = ({
  subtitle = "Kitchen & Dining",
  inverted = false,
  hideSubtitleOnMobile = false,
  iconSize = "md",
}) => (
  <div className="flex items-center gap-2.5 min-w-0">
    <div
      className={clsx(
        "flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm",
        iconSize === "sm" ? "h-9 w-9" : "h-10 w-10"
      )}
    >
      <SaffronLogo className={iconSize === "sm" ? "h-5 w-5" : "h-6 w-6"} />
    </div>
    <div className="min-w-0">
      <span
        className={clsx(
          "font-display font-bold tracking-tight truncate block transition-colors",
          iconSize === "sm" ? "text-lg" : "text-xl",
          inverted ? "text-white" : "text-slate-900"
        )}
      >
        Saffron{" "}
        <span className={inverted ? "text-brand-400" : "text-brand-600"}>Lounge</span>
      </span>
      {subtitle && (
        <span
          className={clsx(
            "text-[11px] font-medium -mt-1 truncate transition-colors",
            hideSubtitleOnMobile ? "hidden sm:block" : "block",
            inverted ? "text-slate-300/90" : "text-slate-400"
          )}
        >
          {subtitle}
        </span>
      )}
    </div>
  </div>
);
