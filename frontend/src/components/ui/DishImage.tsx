import React, { useEffect, useState } from "react";
import clsx from "clsx";
import { Utensils } from "lucide-react";
import { resolveMediaUrl } from "../../api/client";

interface DishImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  imgClassName?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  variant?: "thumb" | "card" | "detail";
}

/**
 * Shared food image container resolving backend media URLs and rendering
 * consistent kitchen fallback artwork when a dish photo is missing or fails to load.
 */
export const DishImage: React.FC<DishImageProps> = ({
  src,
  alt,
  className,
  imgClassName,
  fallbackTitle,
  fallbackSubtitle = "Freshly prepared to order",
  variant = "card",
}) => {
  const imageUrl = resolveMediaUrl(src);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  return (
    <div className={clsx("overflow-hidden bg-slate-100", className)}>
      {imageUrl && !hasError ? (
        <img
          src={imageUrl}
          alt={alt}
          onError={() => setHasError(true)}
          className={clsx("h-full w-full object-cover", imgClassName)}
        />
      ) : variant === "thumb" ? (
        <div className="flex h-full w-full items-center justify-center text-slate-400">
          <Utensils className="h-5 w-5" aria-hidden="true" />
        </div>
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 px-6 text-center">
          <div
            className={clsx(
              "flex items-center justify-center rounded-2xl bg-white/10 text-brand-400 ring-1 ring-white/15",
              variant === "detail" ? "h-16 w-16" : "h-12 w-12"
            )}
          >
            <Utensils className={variant === "detail" ? "h-8 w-8" : "h-6 w-6"} aria-hidden="true" />
          </div>
          <p
            className={clsx(
              "font-semibold text-slate-200",
              variant === "detail" ? "mt-4 text-sm" : "mt-3 text-xs tracking-wide text-slate-300"
            )}
          >
            {fallbackTitle || alt}
          </p>
          <p
            className={clsx(
              "text-slate-400",
              variant === "detail" ? "mt-1 text-xs" : "mt-0.5 text-[11px]"
            )}
          >
            {fallbackSubtitle}
          </p>
        </div>
      )}
    </div>
  );
};
