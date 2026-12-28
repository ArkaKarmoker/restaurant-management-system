import React, { useState } from "react";
import { Star } from "lucide-react";
import clsx from "clsx";
import { InlineDivider } from "./InlineDivider";

const RATING_LABELS: Record<number, string> = {
  1: "Poor",
  2: "Fair",
  3: "Good",
  4: "Very Good",
  5: "Excellent",
};

interface StarRatingProps {
  value: number;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASSES = {
  xs: "h-3 w-3",
  sm: "h-3.5 w-3.5",
  md: "h-4 w-4",
  lg: "h-5 w-5",
};

/** Read-only 5-star visual indicator supporting rounded half-star or full-star display. */
export const StarRating: React.FC<StarRatingProps> = ({ value, size = "sm", className }) => {
  const rounded = Math.round(value * 2) / 2;
  const iconClass = SIZE_CLASSES[size];

  return (
    <span
      className={clsx("inline-flex items-center gap-0.5", className)}
      aria-label={`${value.toFixed(1)} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((star) => {
        const filled = rounded >= star;
        const half = !filled && rounded >= star - 0.5;
        return (
          <span key={star} className="relative inline-flex">
            <Star
              className={clsx(
                iconClass,
                filled
                  ? "fill-amber-400 text-amber-400"
                  : "fill-slate-100 text-slate-300"
              )}
              aria-hidden="true"
            />
            {half && (
              <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden">
                <Star
                  className={clsx(iconClass, "fill-amber-400 text-amber-400")}
                  aria-hidden="true"
                />
              </span>
            )}
          </span>
        );
      })}
    </span>
  );
};

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  disabled?: boolean;
}

/** Accessible interactive 1–5 star rating picker with hover preview and label. */
export const StarRatingInput: React.FC<StarRatingInputProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  const [hovered, setHovered] = useState<number>(0);
  const activeRating = hovered || value;

  return (
    <div className="flex items-center gap-3">
      <div
        role="radiogroup"
        aria-label="Select star rating"
        className="inline-flex items-center gap-1"
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeRating;
          return (
            <button
              key={star}
              type="button"
              role="radio"
              aria-checked={value === star}
              aria-label={`${star} star${star === 1 ? "" : "s"} — ${RATING_LABELS[star]}`}
              disabled={disabled}
              onMouseEnter={() => setHovered(star)}
              onClick={() => onChange(star)}
              className="rounded-lg p-1 transition hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 disabled:opacity-50"
            >
              <Star
                className={clsx(
                  "h-6 w-6 transition-colors",
                  filled
                    ? "fill-amber-400 text-amber-400"
                    : "fill-slate-100 text-slate-300 hover:text-amber-300"
                )}
              />
            </button>
          );
        })}
      </div>
      {activeRating > 0 && (
        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2.5 py-0.5">
          <span>{activeRating}.0</span>
          <InlineDivider tone="amber" size="xs" />
          <span>{RATING_LABELS[activeRating]}</span>
        </span>
      )}
    </div>
  );
};
