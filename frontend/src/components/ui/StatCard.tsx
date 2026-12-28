import React from "react";
import clsx from "clsx";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "./Skeleton";

export type StatCardTone = "default" | "emerald" | "amber" | "rose";

const TONE_CLASSES: Record<
  StatCardTone,
  { card: string; label: string; value: string; skeleton: string }
> = {
  default: {
    card: "border-slate-200 bg-white shadow-sm",
    label: "text-slate-400",
    value: "text-slate-900",
    skeleton: "bg-slate-200/80",
  },
  emerald: {
    card: "border-emerald-200 bg-emerald-50/70",
    label: "text-emerald-700",
    value: "text-emerald-900",
    skeleton: "bg-emerald-200/70",
  },
  amber: {
    card: "border-amber-200 bg-amber-50/70",
    label: "text-amber-700",
    value: "text-amber-900",
    skeleton: "bg-amber-200/70",
  },
  rose: {
    card: "border-rose-200 bg-rose-50/60",
    label: "text-rose-700",
    value: "text-rose-900",
    skeleton: "bg-rose-200/70",
  },
};

interface StatCardProps {
  label: string;
  value: React.ReactNode;
  subtext?: React.ReactNode;
  icon?: LucideIcon;
  iconClassName?: string;
  valueClassName?: string;
  tone?: StatCardTone;
  compact?: boolean;
  isLoading?: boolean;
}

/** Shared KPI & status counter card used across admin dashboard, reports, billing, and floor views. */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subtext,
  icon: Icon,
  iconClassName,
  valueClassName,
  tone = "default",
  compact = false,
  isLoading = false,
}) => {
  const theme = TONE_CLASSES[tone];

  return (
    <div
      className={clsx(
        "rounded-2xl border",
        compact ? "p-4" : "p-5",
        Icon ? "flex items-start justify-between" : undefined,
        theme.card
      )}
    >
      <div>
        <p className={clsx("text-xs font-bold uppercase tracking-wider", theme.label)}>{label}</p>
        {isLoading ? (
          <Skeleton className={clsx("mt-2 h-7 w-12", theme.skeleton)} />
        ) : (
          <p
            className={clsx(
              "mt-2 text-2xl font-extrabold",
              valueClassName ?? theme.value
            )}
          >
            {value}
          </p>
        )}
        {subtext && <p className="mt-1 text-xs text-slate-500">{subtext}</p>}
      </div>
      {Icon && (
        <div className={clsx("rounded-2xl p-3", iconClassName)}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </div>
      )}
    </div>
  );
};
